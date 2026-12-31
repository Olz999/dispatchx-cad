// Phase 4: buildings, vehicles, the shop, rosters, vehicle condition and player-built hospitals.
// These are added onto the Engine class, so they share its state (this.s) and helpers.
const CAT = require('../../src/shared/catalog.json');
const MIN = 60000;
const hav = (a, b, c, d) => { const R = 6371000, r = Math.PI / 180, dl = (c - a) * r, dg = (d - b) * r; const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const B = (code) => CAT.buildings.find((b) => b.code === code);
const V = (code) => CAT.vehicles.find((v) => v.code === code);
const HT = (code) => CAT.hospitalTypes.find((h) => h.code === code);

/** Minutes since midnight in UK time. */
function ukMinutes(ms) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms));
  const g = (t) => Number(p.find((x) => x.type === t).value);
  return (g('hour') % 24) * 60 + g('minute') + new Date(ms).getUTCSeconds() / 60;
}
/** The shift windows a vehicle can work: 12 hours from 06:00 and, for round-the-clock vehicles, 12 hours from 18:00, staggered by the vehicle's offset. */
function windows(res, now) {
  const mid = now - ukMinutes(now) * MIN, off = (res.shiftOffset || 0) * MIN, out = [];
  for (let k = -1; k <= 2; k++) {
    const day = mid + k * 1440 * MIN + 360 * MIN + off;
    out.push({ start: day, end: day + 720 * MIN, kind: 'day' });
    if (res.staffing !== 'days') out.push({ start: day + 720 * MIN, end: day + 1440 * MIN, kind: 'night' });
  }
  return out;
}
const current = (res, now) => windows(res, now).find((w) => now >= w.start && now < w.end) || null;
const nextStart = (res, now) => windows(res, now).filter((w) => w.start > now).sort((a, b) => a.start - b.start)[0] || null;
const hhmm = (ms) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));

/** What a hospital can treat, from the departments it has bought. */
function capsOf(h) {
  const d = new Set(h.depts || []), caps = [];
  if (d.has('ed')) caps.push('ed');
  if (d.has('paeds')) caps.push('paeds');
  if (d.has('delivery')) caps.push('maternity');
  if (d.has('stroke') || d.has('hasu')) caps.push('stroke');
  if (d.has('ppci') || d.has('cardiology')) caps.push('ppci');
  if (d.has('trauma')) { caps.push(h.type === 'major' && d.has('critical') ? 'mtc' : 'tu'); }
  if (!caps.length) caps.push('miu');
  return caps;
}

const methods = {
  // ---------- helpers ----------
  buildingSpaces(st) { return (st.spaces || 0) + 2 * ((st.upgrades && st.upgrades.parking) || 0); },
  buildingUsed(st) { return this.s.resources.filter((r) => r.stationId === st.id).length; },
  nextCallsign(v) {
    const used = new Set(this.s.resources.map((r) => r.callsign));
    for (let i = 0; i < 500; i++) { const c = v.prefix + String(Math.floor(100 + Math.random() * 900)); if (!used.has(c)) return c; }
    return v.prefix + Date.now().toString().slice(-5);
  },
  spend(cost) { if (this.s.credits < cost) return false; this.s.credits -= cost; return true; },
  // Buildings of the same service keep the full gap. Buildings of different services may stand close together (a fire
  // station beside an ambulance station or hospital is normal), so they only need to avoid sitting on top of each other.
  placeOk(lat, lng, minM = 120, service = 'ambulance', code = null) {
    if (typeof lat !== 'number' || typeof lng !== 'number' || !isFinite(lat) || !isFinite(lng)) return 'Choose a place on the map.';
    const rg = this.s.region;
    if (rg && rg.center && hav(lat, lng, rg.center[0], rg.center[1]) > rg.radiusKm * 1250) return 'That is outside your play area.';
    const near = (o, m) => { const d = hav(lat, lng, o.lat, o.lng); return d < m ? `Too close to ${o.name}. Keep at least ${m} m away (it is ${Math.round(d)} m).` : null; };
    const OTHER = 25;
    // A Custody Suite or Police Control Room may stand next to a different police building (they usually share a site),
    // but two of the same kind keep the full gap.
    const SUPPORT = new Set(['CUSTODY', 'PCR']);
    for (const st of this.s.stations) { const same = (st.service || 'ambulance') === service && !((SUPPORT.has(code) || SUPPORT.has(st.code)) && code !== st.code); const bad = near(st, same ? minM : Math.min(minM, OTHER)); if (bad) return bad; }
    for (const h of this.s.hospitals) { const bad = near(h, service === 'ambulance' ? minM : Math.min(minM, OTHER)); if (bad) return bad; }
    return null;
  },
  cleanName(n, max = 40) { return String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); },

  // ---------- vehicles ----------
  makeVehicle(code, st, { now = this.s.clock.sim, fresh = true } = {}) {
    const v = V(code), s = this.s;
    const idx = (s.seq.vehicle = (s.seq.vehicle || 0) + 1);
    const res = {
      service: v.service || 'ambulance', callsign: this.nextCallsign(v), type: code, stationId: st.id, station: st.name, status: 'AT POST', crew: v.crew,
      incidentId: null, lat: st.lat + (Math.random() - 0.5) * 0.0006, lng: st.lng + (Math.random() - 0.5) * 0.0006, dest: null, dwellUntil: 0,
      routeLine: null, etaAt: 0, locationText: st.name, routing: 0, mealTaken: false, breakUntil: 0, preBreak: null, mobileAt: 0, clearSince: 0,
      staffing: 'both', shiftOffset: ((s.seq.shift = (s.seq.shift || 0) + 1) - 1) % 8 * 15, fuel: 100, clean: 100, health: 100,
    };
    // Roughly one vehicle in three is staffed in the daytime only, so there are fewer crews on at night.
    if (idx % 3 === 0) {
      res.staffing = 'days';
      if (fresh) { const w = windows(res, now).find((x) => x.kind === 'day' && now >= x.start && x.end - now >= 8 * 60 * MIN); if (!w) res.staffing = 'both'; }
    }
    if (fresh) { res.shiftStart = now; res.shiftEnd = now + 12 * 60 * MIN; return res; }
    const cw = current(res, now);
    if (cw) { res.shiftStart = cw.start; res.shiftEnd = cw.end; }
    else { res.status = 'END OF SHIFT'; const n = nextStart(res, now); res.shiftStart = n.start; res.shiftEnd = n.end; res.offDuty = true; }
    return res;
  },
  buildStartingFleet(st) {
    const out = []; const s = this.s;
    CAT.start.vehicles.forEach((code, i) => {
      const r = this.makeVehicle(code, st, { fresh: false }); out.push(r); s.resources.push(r);
    });
    // The first four vehicles stay on all day and night; the rest follow the usual pattern.
    return out;
  },

  // ---------- shop ----------
  shopBuyBuilding({ code, lat, lng, name }) {
    const b = B(code); if (!b) return { ok: false, error: 'Unknown building.' };
    if (b.limit && this.s.stations.filter((x) => x.code === code).length >= b.limit) return { ok: false, error: `You can only have ${b.limit} ${b.name}.` };
    const bad = this.placeOk(lat, lng, 120, b.service || 'ambulance', b.code); if (bad) return { ok: false, error: bad };
    const nm = this.cleanName(name) || `${b.name} ${this.s.stations.filter((x) => x.code === code).length + 1}`;
    // Your first Custody Suite is free.
    const cost = code === 'CUSTODY' && !this.s.stations.some((x) => x.code === 'CUSTODY') ? 0 : b.cost;
    if (!this.spend(cost)) return { ok: false, error: `You need ${cost.toLocaleString('en-GB')} credits.` };
    const id = 'b' + (this.s.seq.building = (this.s.seq.building || 0) + 1);
    this.s.stations.push({ id, code, name: nm, lat, lng, type: b.service || 'ambulance', service: b.service || 'ambulance', spaces: b.spaces, upgrades: { parking: 0, wash: 0, fuel: 0, workshop: 0 } });
    this.log('good', `Built ${nm} (${b.name}) for ${cost.toLocaleString('en-GB')} credits.`);
    // The first fire station that takes calls comes with one pump (a Water Pump if it is an On-Call Fire Station), free of charge.
    let starter = null;
    if (b.service === 'fire' && CAT.fire.starter.calls.includes(code) && !this.s.fireStarter) {
      this.s.fireStarter = true;
      const vc = code === 'ON-CALL FS' ? CAT.fire.starter.onCallVehicle : CAT.fire.starter.vehicle;
      const r = this.makeVehicle(vc, this.s.stations.find((x) => x.id === id)); this.s.resources.push(r); starter = r.callsign;
      this.log('good', `${nm} opens with a ${V(vc).name}, ${r.callsign}. It comes with the station at no charge.`);
    }
    // The first police station that takes calls comes with two Incident Response Vehicles, free of charge.
    if (b.service === 'police' && CAT.police.starter.calls.includes(code) && !this.s.policeStarter) {
      this.s.policeStarter = true;
      const st = this.s.stations.find((x) => x.id === id), vc = CAT.police.starter.vehicle, names = [];
      for (let i = 0; i < CAT.police.starter.count; i++) { if (this.buildingUsed(st) >= this.buildingSpaces(st)) break; const r = this.makeVehicle(vc, st); this.s.resources.push(r); names.push(r.callsign); }
      starter = names.join(' and ');
      this.log('good', `${nm} opens with ${names.length} ${V(vc).name}${names.length === 1 ? '' : 's'}, ${starter}. They come with the station at no charge.`);
    }
    return { ok: true, id, name: nm, starter };
  },
  shopBuyVehicle({ code, stationId }) {
    const v = V(code); if (!v) return { ok: false, error: 'Unknown vehicle.' };
    const st = this.s.stations.find((x) => x.id === stationId); if (!st) return { ok: false, error: 'Choose a building to base it at.' };
    if (!v.at.includes(st.code)) return { ok: false, error: `${v.name} cannot be based at this type of building.` };
    if (this.buildingUsed(st) >= this.buildingSpaces(st)) return { ok: false, error: `${st.name} has no free parking spaces.` };
    if (!this.spend(v.cost)) return { ok: false, error: `You need ${v.cost.toLocaleString('en-GB')} credits.` };
    const r = this.makeVehicle(code, st); this.s.resources.push(r);
    this.log('good', `Bought ${v.name} ${r.callsign} for ${v.cost.toLocaleString('en-GB')} credits. Based at ${st.name}.`);
    return { ok: true, callsign: r.callsign };
  },
  shopUpgradeBuilding({ stationId, upgrade }) {
    const st = this.s.stations.find((x) => x.id === stationId), u = CAT.buildingUpgrades[upgrade], b = st && B(st.code);
    if (!st || !u) return { ok: false, error: 'Unknown upgrade.' };
    if (!b.upgrades.includes(upgrade)) return { ok: false, error: `${u.name} is not available at this building.` };
    st.upgrades = st.upgrades || { parking: 0, wash: 0, fuel: 0, workshop: 0 };
    if ((st.upgrades[upgrade] || 0) >= u.max) return { ok: false, error: `${u.name} is already at its maximum here.` };
    if (!this.spend(u.cost)) return { ok: false, error: `You need ${u.cost.toLocaleString('en-GB')} credits.` };
    st.upgrades[upgrade] = (st.upgrades[upgrade] || 0) + 1;
    this.log('good', `${u.name} added at ${st.name} for ${u.cost.toLocaleString('en-GB')} credits.`);
    return { ok: true };
  },
  shopBuyHospital({ hType, lat, lng, name }) {
    const type = hType, t = HT(type); if (!t) return { ok: false, error: 'Unknown hospital type.' };
    const bad = this.placeOk(lat, lng, 300); if (bad) return { ok: false, error: bad };
    const nm = this.cleanName(name) || `${t.name} ${(this.s.playerHospitals || []).length + 1}`;
    if (!this.spend(t.cost)) return { ok: false, error: `You need ${t.cost.toLocaleString('en-GB')} credits.` };
    const id = 'ph' + (this.s.seq.hospital = (this.s.seq.hospital || 0) + 1);
    const h = { id, name: nm, short: nm, lat, lng, type, depts: ['ed'], player: true, bays: 6, emergency: true };
    h.caps = capsOf(h);
    (this.s.playerHospitals ||= []).push(h); this.refreshHospitals();
    this.log('good', `Built ${nm} (${t.name}) for ${t.cost.toLocaleString('en-GB')} credits.`);
    return { ok: true, id, name: nm };
  },
  shopBuyDept({ hospitalId, dept }) {
    const h = (this.s.playerHospitals || []).find((x) => x.id === hospitalId), d = CAT.departments[dept];
    if (!h || !d) return { ok: false, error: 'Unknown department.' };
    if (!HT(h.type).depts.includes(dept)) return { ok: false, error: `${d.name} is not available at this type of hospital.` };
    if (h.depts.includes(dept)) return { ok: false, error: `${h.name} already has ${d.name}.` };
    if (!this.spend(d.cost)) return { ok: false, error: `You need ${d.cost.toLocaleString('en-GB')} credits.` };
    h.depts.push(dept); h.caps = capsOf(h); this.refreshHospitals();
    this.log('good', `${d.name} added at ${h.name} for ${d.cost.toLocaleString('en-GB')} credits.`);
    return { ok: true };
  },
  setupStation({ lat, lng, name }) {
    if (!this.s.setup || this.s.setup.stage !== 'station') return { ok: false, error: 'Your first station is already placed.' };
    const rg = this.s.region;
    if (typeof lat !== 'number' || typeof lng !== 'number') return { ok: false, error: 'Choose a place on the map.' };
    if (rg && rg.center && hav(lat, lng, rg.center[0], rg.center[1]) > rg.radiusKm * 1250) return { ok: false, error: 'That is outside your play area.' };
    const b = B(CAT.start.building), id = 'b' + (this.s.seq.building = (this.s.seq.building || 0) + 1);
    const st = { id, code: b.code, name: this.cleanName(name) || `${rg.name} Ambulance Station`, lat, lng, type: 'ambulance', service: 'ambulance', spaces: b.spaces, upgrades: { parking: 0, wash: 0, fuel: 0, workshop: 0 } };
    this.s.stations = [st]; this.s.resources = []; this.s.seq.vehicle = 0; this.s.seq.shift = 0;
    this.buildStartingFleet(st);
    this.s.setup = this.s.hospitalMode === 'player' && !(this.s.playerHospitals || []).length ? { stage: 'hospital' } : null;
    this.s.events = [{ id: 1, t: this.s.clock.sim, kind: 'info', text: `${st.name} opened with ${this.s.resources.length} vehicles.` }];
    return { ok: true };
  },
  // Your first hospital is free: a standard hospital with a few basic departments.
  setupHospital({ lat, lng, name }) {
    if (!this.s.setup || this.s.setup.stage !== 'hospital') return { ok: false, error: 'Your first hospital is already built.' };
    const bad = this.placeOk(lat, lng, 300); if (bad) return { ok: false, error: bad };
    const t = HT(CAT.start.hospital.type), id = 'ph' + (this.s.seq.hospital = (this.s.seq.hospital || 0) + 1);
    const h = { id, name: this.cleanName(name) || `${this.s.region.name} Hospital`, lat, lng, type: t.code, depts: [...CAT.start.hospital.depts], player: true, bays: 6, emergency: true };
    h.short = h.name; h.caps = capsOf(h);
    (this.s.playerHospitals ||= []).push(h); this.refreshHospitals();
    this.s.setup = null;
    this.log('good', `${h.name} opened.`);
    return { ok: true, name: h.name };
  },
  rename({ kind, id, name }) {
    const nm = this.cleanName(name, kind === 'vehicle' ? 12 : 40); if (!nm) return { ok: false, error: 'Enter a name.' };
    if (kind === 'building') {
      const st = this.s.stations.find((x) => x.id === id); if (!st) return { ok: false, error: 'Unknown building.' };
      if (this.s.stations.some((x) => x.id !== id && x.name.toLowerCase() === nm.toLowerCase())) return { ok: false, error: 'Another building already has that name.' };
      st.name = nm; for (const r of this.s.resources) if (r.stationId === id) r.station = nm;
      return { ok: true };
    }
    if (kind === 'hospital') {
      const h = (this.s.playerHospitals || []).find((x) => x.id === id); if (!h) return { ok: false, error: 'Only hospitals you have built can be renamed.' };
      h.name = nm; h.short = nm; this.refreshHospitals(); return { ok: true };
    }
    if (kind === 'vehicle') {
      const r = this.s.resources.find((x) => x.callsign === id); if (!r) return { ok: false, error: 'Unknown vehicle.' };
      const cs = nm.toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (!cs) return { ok: false, error: 'Use letters, numbers or a dash.' };
      if (this.s.resources.some((x) => x.callsign === cs && x !== r)) return { ok: false, error: 'Another vehicle already has that callsign.' };
      const old = r.callsign;
      if (this.routes.has(old)) { this.routes.set(cs, this.routes.get(old)); this.routes.delete(old); }
      for (const i of this.s.incidents) if (i.conveyingBy === old) i.conveyingBy = cs;
      if (this.prevSt && this.prevSt.has(old)) { this.prevSt.set(cs, this.prevSt.get(old)); this.prevSt.delete(old); }
      for (const p of this.s.pinned || []) if (p.callsign === old) p.callsign = cs;
      r.callsign = cs; return { ok: true, callsign: cs };
    }
    return { ok: false, error: 'Unknown item.' };
  },

  // ---------- rosters: staggered 12 hour shifts, crews return to base and sign off ----------
  shiftsOn() { return this.s.settings.shiftsEnabled !== false; },

  /** Player override of a crew's shift (only while the Resource shifts setting is on). */
  shiftAction(callsign, mode, minutes = 0) {
    if (!this.shiftsOn()) return { ok: false, error: 'Resource shifts are switched off in Settings.' };
    const r = this.s.resources.find((x) => x.callsign === callsign); if (!r) return { ok: false, error: 'Unknown vehicle.' };
    const now = this.s.clock.sim, MAXLEN = 16 * 60 * MIN, st = this.station(r);
    if (r.status === 'CREW EMERGENCY') return { ok: false, error: `${callsign} has a crew emergency.` };
    if (mode === 'extend') {
      const m = Math.max(0, Math.min(240, Math.round(+minutes || 0)));
      if (!m) return { ok: false, error: 'Choose how long to extend the shift.' };
      if (r.status === 'END OF SHIFT') return { ok: false, error: `${callsign} crew is off duty. Start a new shift instead.` };
      if (r.shiftEnd + m * MIN - r.shiftStart > MAXLEN) return { ok: false, error: 'A shift cannot run longer than 16 hours in total.' };
      r.shiftEnd += m * MIN; r.shiftOver = true;
      this.log('info', `${callsign} shift extended by ${m} minutes, now ending at ${hhmm(r.shiftEnd)}.`); return { ok: true };
    }
    if (mode === 'end') {
      if (r.status === 'END OF SHIFT') return { ok: false, error: `${callsign} crew is already off duty.` };
      r.shiftEnd = now; r.shiftOver = true;
      this.log('info', `${callsign} shift ended early. The crew will sign off when free.`); return { ok: true };
    }
    if (mode === 'start') {
      if (r.status !== 'END OF SHIFT') return { ok: false, error: `${callsign} crew is already on duty.` };
      if (r.serviceUntil) return { ok: false, error: `${callsign} is being serviced.` };
      r.status = 'AT POST'; r.offDuty = false; r.signOff = false; r.shiftStart = now; r.shiftEnd = now + 12 * 60 * MIN; r.shiftOver = true; r.mealTaken = false;
      r.lat = st.lat; r.lng = st.lng;
      this.log('info', `${callsign} crew signed on early at ${st.name} (until ${hhmm(r.shiftEnd)}).`); return { ok: true };
    }
    return { ok: false, error: 'Unknown shift action.' };
  },

  tickShifts() {
    const s = this.s, now = s.clock.sim;
    if (!this.shiftsOn()) {   // shifts switched off: crews never sign off, anyone off duty signs straight back on
      for (const r of s.resources) {
        if (r.status !== 'END OF SHIFT' || r.serviceUntil) continue;
        const st = this.station(r); r.postId = null; r.status = 'AT POST'; r.offDuty = false; r.signOff = false; r.lat = st.lat; r.lng = st.lng;
      }
      for (const r of s.resources) { r.shiftStart = now; r.shiftEnd = now + 12 * 60 * MIN; r.signOff = false; }
      return;
    }
    for (const r of s.resources) {
      if (r.shiftOffset == null) { r.shiftOffset = 0; r.staffing = r.staffing || 'both'; }
      if (!r.shiftEnd) { const w = current(r, now); if (w) { r.shiftStart = w.start; r.shiftEnd = w.end; } else r.shiftEnd = now + 12 * 60 * MIN; }
      if (r.status === 'CREW EMERGENCY') continue;
      if (r.status === 'END OF SHIFT') {
        const w = current(r, now);
        if (w && now >= w.start && now >= (r.signOnAt || 0) && (r.offDuty || r.shiftEnd <= now)) {
          r.status = 'AT POST'; r.offDuty = false; r.signOff = false; r.shiftStart = w.start; r.shiftEnd = w.end; r.mealTaken = false;
          r.lat = this.station(r).lat; r.lng = this.station(r).lng;
          this.log('info', `${r.callsign} crew signed on at ${this.station(r).name} (${hhmm(w.start)} to ${hhmm(w.end)}).`);
        }
        continue;
      }
      if (now < r.shiftEnd) continue;
      if (BUSY_NOW.has(r.status) || r.status === 'MEAL BREAK' || r.status === 'ALLOCATED') continue;   // finish the job first
      if (r.status === 'AT POST' || r.status === 'OOS AVAILABLE' || r.status === 'OOS UNAVAILABLE') {
        if (r.serviceUntil) continue;
        r.status = 'END OF SHIFT'; r.signOff = false; r.offDuty = false; r.incidentId = null; r.signOnAt = now + 10 * MIN;
        const st = this.station(r); r.lat = st.lat; r.lng = st.lng;
        this.log('info', `${r.callsign} crew signed off at ${st.name}.`);
        this.alert('shiftEnd', { text: `${r.callsign} crew has signed off at ${st.name}.`, callsign: r.callsign });
      } else if (r.status !== 'TO POST') {
        r.signOff = true; r.dwellUntil = 0;
        this.log('info', `${r.callsign} is at the end of its shift and is returning to ${this.station(r).name} to sign off.`);
        this.sendHome(r);
      }
    }
  },

  // ---------- vehicle condition: fuel, cleanliness and mechanical health ----------
  tickCondition(dtReal) {
    const m = dtReal / MIN, sim = this.s.clock.sim;
    for (const r of this.s.resources) {
      if (r.fuel == null) { r.fuel = 100; r.clean = 100; r.health = 100; }
      const moving = r.status === 'MOBILE' || r.status === 'TRANSPORTING' || r.status === 'TO POST';
      if (moving) { r.fuel = Math.max(3, r.fuel - 0.6 * m); r.health = Math.max(5, r.health - 0.12 * m); r.clean = Math.max(5, r.clean - 0.1 * m); }
      else if (r.status === 'AT SCENE') r.clean = Math.max(5, r.clean - 0.2 * m);
      else if (r.status === 'AT HOSPITAL' || r.status === 'HANDOVER' || r.status === 'AT CUSTODY' || r.status === 'BOOKING IN') r.clean = Math.max(5, r.clean - 0.4 * m);
      const st = this.station(r); if (!st) continue; const u = st.upgrades || {};
      if (r.serviceUntil && r.status === 'OOS UNAVAILABLE' && r.serviceNote) {   // an automatic servicing stop from an older save: release it
        r.serviceUntil = 0; r.serviceFix = []; r.serviceNote = ''; r.status = 'AT POST'; r.oosReason = '';
      }
      if (r.serviceUntil) {
        if (sim >= r.serviceUntil) { r.serviceUntil = 0; for (const k of r.serviceFix || []) r[k] = 100; r.serviceFix = []; r.serviceNote = ''; if (r.status === 'OOS UNAVAILABLE') r.status = 'AT POST'; this.log('info', `${r.callsign} has finished servicing and is back at post.`); }
        continue;
      }
      if (r.status !== 'AT POST') continue;
      // Vehicles top themselves up while they wait at post: quickly with on-site facilities, slowly without. They are never taken out of service automatically.
      r.fuel = Math.min(100, r.fuel + (u.fuel ? 6 : 1.5) * m);
      r.clean = Math.min(100, r.clean + (u.wash ? 5 : 1) * m);
      r.health = Math.min(100, r.health + (u.workshop ? 3 : 0.5) * m);
    }
  },
};
const BUSY_NOW = new Set(['MOBILE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL', 'HANDOVER', 'AT CUSTODY', 'BOOKING IN']);

function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install, capsOf, current, nextStart, hhmm, ukMinutes, CAT };
