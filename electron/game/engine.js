// The game engine. Runs in the main process: owns the state, advances the game clock,
// generates calls, moves vehicles along real roads and runs the incident life cycle.
const { hav } = require('../geo/geo');
const { newGameState, createInitialState, DEFAULT_RULES } = require('./state');
const D = require('./data');

const MIN = 60000;
const NEV = require('../../src/shared/notif-events.json');
const { shiftTimes } = require('./saves');
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const MOVING = new Set(['MOBILE', 'TRANSPORTING', 'TO POST']);
const AVAILABLE = new Set(['AT POST', 'TO POST', 'CLEAR', 'AVAILABLE']);            // free to allocate straight away
const OOS_REASONS = {
  'OOS AVAILABLE': ['Refuelling', 'Facilities', 'Paperwork', 'Meeting', 'Cleaning', 'Manager On-Call', 'Other'],
  'OOS UNAVAILABLE': ['Refuelling', 'Facilities', 'Paperwork', 'Meeting', 'Cleaning', 'Breakdown', 'RTC', 'Equipment Fault', 'Contaminated', 'Welfare', 'Manager On-Call', 'Other'],
};
// Vehicles needed by nature of call (by group id without its category). Anything not listed needs one.
const REQUIRED_BY_GROUP = {
  'cardiac-arrest': 2, 'respiratory-arrest': 2, 'unconscious-abnormal-breathing': 2, 'drowning': 2, 'catastrophic-haemorrhage': 2,
  'major-trauma-critical': 2, 'rtc-critical': 3, 'rtc-rollover-critical': 2, 'electrocution-critical': 2, 'maternity-critical': 2,
  'newborn-not-breathing-normally': 2, 'burns-critical': 2, 'major-trauma-serious': 2, 'rtc-pedestrian': 2, 'rtc-cyclist': 1,
  'rtc-motorcyclist': 2, 'crush-injury': 2, 'fall-height': 2, 'childbirth-complicated': 2,
};
const NO_ALLOC = new Set(['OOS UNAVAILABLE', 'END OF SHIFT', 'CREW EMERGENCY', 'MEAL BREAK']);  // cannot be allocated at all (OOS AVAILABLE can, in an emergency)
const BUSY = new Set(['ALLOCATED', 'MOBILE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL', 'HANDOVER', 'AT CUSTODY', 'BOOKING IN']);
const CLOSE_REASONS = new Set(['No longer required', 'False alarm / good intent', 'Duplicate incident', 'Cancelled by caller']);
const { conveyChance } = require('./conveyance');
const CONVEY_CHANCE = { 1: 0.95, 2: 0.85, 3: 0.55, 4: 0.3, 5: 1, 6: 0 };   // Urgent (HCP) patients always need hospital

function posAt(route, el) {
  const { pts, cum } = route;
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= el) lo = mid; else hi = mid; }
  const span = cum[hi] - cum[lo];
  const f = span > 0 ? Math.min(1, Math.max(0, (el - cum[lo]) / span)) : 1;
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f];
}
// Douglas-Peucker: keeps every real bend of the road, drops only points that lie on a straight stretch.
function simplify(pts, maxPts = 300) {
  const R = 111200; const k = Math.cos((pts[0][0] * Math.PI) / 180);
  const xy = pts.map((p) => [p[1] * R * k, p[0] * R]);
  const dp = (tol) => {
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [i, j] = stack.pop(); let best = 0, bi = -1;
      const [ax, ay] = xy[i], [bx, by] = xy[j]; const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      for (let n = i + 1; n < j; n++) {
        let t = L2 ? ((xy[n][0] - ax) * dx + (xy[n][1] - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(xy[n][0] - (ax + t * dx), xy[n][1] - (ay + t * dy));
        if (d > best) { best = d; bi = n; }
      }
      if (best > tol && bi > 0) { keep[bi] = 1; stack.push([i, bi], [bi, j]); }
    }
    const out = []; out.idx = []; for (let n = 0; n < pts.length; n++) if (keep[n]) { out.push([Math.round(pts[n][0] * 1e5) / 1e5, Math.round(pts[n][1] * 1e5) / 1e5]); out.idx.push(n); }
    return out;
  };
  let tol = 3, out = pts.length > 2 ? dp(tol) : Object.assign(pts.map((p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5]), { idx: pts.map((_, i) => i) });
  while (out.length > maxPts && tol < 200) { tol *= 2; out = dp(tol); }
  return out;
}
const pathLen = (pts) => { let d = 0; for (let i = 1; i < pts.length; i++) d += hav(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); return d; };

const { trustOf } = require('./trusts');
const { migrate } = require('./saves');
const SVCS = require('./services');
const TRI = require('./triage');
const HOSP = require('./hospitals');
const ECON = require('./economy');
const { pickHouseNumber } = require('../geo/geo');

const DEFAULT_SETTINGS_MAPLAYERS = { incidents: true, resources: true, ambulance: true, police: true, fire: true, hospitals: true, other: true, routes: true, crow: true };
class Engine {
  constructor({ state, router, getWorld, live = null }) {
    this.s = state; this.router = router; this.getWorld = getWorld; this.live = live;
    this.routes = new Map(); this.tok = 0; this.tickN = 0;
    this.s.banners = this.s.banners || [];
    if (this.s.clock) this.s.clock.real = Date.now();
    this.s.rules = { ...DEFAULT_RULES, ...(this.s.rules || {}) };
    for (const r of this.s.resources) { r.routing = 0; r.routeLine = null; r.etaAt = 0; }
    this.refreshHospitals();
    this.sspInit(); this.applyCatalogue();
  }

  // ---------- world lookups ----------
  refreshHospitals() {
    const w = this.getWorld();
    const rg = this.s.region;
    // Only hospitals inside the play area (the download box has square corners that can reach across the river).
    const inside = (h) => !rg || !rg.center || hav(h[0], h[1], rg.center[0], rg.center[1]) <= Math.min(rg.radiusKm, 10) * 1000;
    const rows = w && w.buildings.hospital.length ? w.buildings.hospital.filter(inside) : [];
    let found = rows.filter((h) => h[2]).map((h) => ({ lat: h[0], lng: h[1], name: h[2], emergency: !!h[3] }));
    if (!found.length) found = D.FALLBACK_HOSPITALS.map((h) => ({ lat: h[0], lng: h[1], name: h[2], emergency: !!h[3] }));
    const old = this.s.hospitals || [];
    this.s.hospitals = [...(this.s.hospitalMode === 'player' ? [] : HOSP.build(rg, found)), ...(this.s.playerHospitals || [])].map((h) => HOSP.enrich({ ...h, ...(old.find((o) => o.id === h.id) ? { load: old.find((o) => o.id === h.id).load, divertUntil: old.find((o) => o.id === h.id).divertUntil } : {}) }));
  }
  randomAddress() {
    const w = this.getWorld();
    const a = w && w.index.random();
    if (a) { const [la, ln, num, street, pc, city] = a.data; return { lat: la, lng: ln, text: [`${pickHouseNumber(num)} ${street}`, city, pc].filter(Boolean).join(', ') }; }
    const l = this.live && this.live.take(); if (l) return l;
    return this.fallbackAddress();
  }
  /** A new hidden truth for a call. Only groups the player's buildings could actually attend are drawn. */
  newTruth() { return TRI.newTruth(this.s.clock.sim, (g) => this.groupAllowed(g)); }
  fallbackAddress() {
    const rg = this.s.region;
    if (!rg || rg.id === 'dartford') { const f = pick(D.FALLBACK_ADDRESSES); return { text: f[0], lat: f[1], lng: f[2] }; }
    const r = rg.radiusKm * Math.sqrt(Math.random()), ang = Math.random() * 2 * Math.PI;
    return { text: `Road near ${rg.name}`, lat: rg.center[0] + (r * Math.cos(ang)) / 111.2, lng: rg.center[1] + (r * Math.sin(ang)) / (111.2 * Math.cos(rg.center[0] * Math.PI / 180)) };
  }
  // ---------- service area (failsafe so calls never appear somewhere the player cannot sensibly cover) ----------
  allowedTrusts() {
    const c = this.s.rules.coverage || {}, set = new Set();
    if (this.s.region.trust) set.add(this.s.region.trust);
    for (const t of c.trusts || []) set.add(t);
    return set;
  }
  acceptsAreas(areas) {          // used while collecting addresses: keep only addresses in a covered trust area
    const c = this.s.rules.coverage; if (!c || !c.enabled) return true;
    const allowed = this.allowedTrusts(); if (!allowed.size) return true;
    const t = trustOf(areas); return !t || allowed.has(t);
  }
  async detectTrust() {
    if (!this.live) return;
    const rg = this.s.region; const id = rg.id;
    try { const t = trustOf(await this.live.areaAt(rg.center[0], rg.center[1])); if (this.s.region.id === id) this.s.region.trust = t || this.s.region.trust || null; } catch {}
  }
  async coverageOk(a, group = null) {
    const c = this.s.rules.coverage; if (!c || !c.enabled) return true;
    const allowed = this.allowedTrusts();
    if (allowed.size) {
      let t = a.areas ? trustOf(a.areas) : null;
      if (!t && this.live) { try { t = trustOf(await this.live.areaAt(a.lat, a.lng)); } catch {} }
      if (t && !allowed.has(t)) return false;
    }
    // A call that involves another service must be covered by that service's buildings (Required Services check).
    if (group && !SVCS.ambulanceOnly(this.groupSpec(group))) return this.requiredServicesOk(group, a);
    const sts = this.stationsOfService('ambulance'); if (!sts.length) return true;
    return this.coveredBy(sts, a);
  }
  async candidateAddress(first) {
    // Only the live collection is used. Downloaded map data is patchy (it was the cause of calls bunching in one town).
    return this.live ? this.live.takeWait(first ? 10000 : 1500) : null;
  }
  // A real address that passes the service-area checks. Gives live mode a few seconds to find one.
  /** What sort of road a collision of this type happens on, or null if the call is not a road collision. */
  roadKind(groupId) {
    const f = this.fireType(groupId) || this.policeType(groupId); if (f && f.road) return f.road;
    const g = TRI.group(groupId); if (!g || !/^rtc-/.test(g.id)) return null;
    if (/Major Trauma|Rollover/.test(g.label)) return 'major';
    if (/Pedestrian|Cyclist/.test(g.label)) return 'urban';
    if (/Motorcyclist/.test(g.label)) return 'bike';
    if (/Animal/.test(g.label)) return 'rural';
    return 'mixed';
  }
  async addressNow(truth) {
    const kind = truth && this.roadKind(truth.group);
    if (kind && this.live && this.live.takeRoad) {
      for (let i = 0; i < 6; i++) { const cand = this.live.takeRoad(kind); if (!cand) break; if (await this.coverageOk(cand, truth && truth.group)) return cand; }
    }
    for (let i = 0; i < 12; i++) {
      const cand = await this.candidateAddress(i === 0);
      if (!cand) break;
      if (await this.coverageOk(cand, truth && truth.group)) return cand;
    }
    return this.fallbackNear(truth && this.groupSpec(truth.group));
  }
  fallbackNear(spec = null) {
    const sv = spec && SVCS.groupService(spec);
    const sts = sv && sv !== 'ambulance' ? this.stationsOfService(sv, { callers: true }) : this.s.stations, st = sts.length ? pick(sts) : null;
    const c = st ? [st.lat, st.lng] : this.s.region.center, rad = Math.min(3, (this.s.rules.coverage || {}).maxKm || 3);
    const r = rad * Math.sqrt(Math.random()), ang = Math.random() * 2 * Math.PI;
    return { text: `Road near ${st ? st.name.replace(/ Ambulance Station$/, '') : this.s.region.name}`, lat: c[0] + (r * Math.cos(ang)) / 111.2, lng: c[1] + (r * Math.sin(ang)) / (111.2 * Math.cos(c[0] * Math.PI / 180)) };
  }
  // The real street address of a place, for buildings: live lookup first, then the nearest address in the downloaded map data.
  async addressOf(lat, lng) {
    if (this.live && this.live.active && this.live.placeAddress) { try { const t = await this.live.placeAddress(lat, lng); if (t) return t; } catch { /* fall through */ } }
    const w = this.getWorld();
    if (w && w.index) {
      const n = w.index.nearest(lat, lng, 5);
      if (n && n.data && n.data[3]) {
        const d = n.data, close = n.dist < 120;
        return [close ? `${d[2]} ${d[3]}` : d[3], d[5], d[4]].filter(Boolean).join(', ');
      }
    }
    return '';
  }
  // Fills in the address of any station or hospital that has none yet. One at a time, so the map service is not hammered.
  async ensureAddresses() {
    if (this._addrBusy) { this._addrAgain = true; return; }
    this._addrBusy = true;
    try {
      do {
        this._addrAgain = false;
        for (const b of [...this.s.stations, ...this.s.hospitals]) {
          if (b.address) continue;
          const key = b.lat + ',' + b.lng; if (this._addrTried && this._addrTried[key] > Date.now()) continue;
          const t = await this.addressOf(b.lat, b.lng);
          if (t) b.address = t; else (this._addrTried ||= {})[key] = Date.now() + 5 * 60000;
        }
      } while (this._addrAgain);
    } catch (err) { /* addresses are cosmetic */ } finally { this._addrBusy = false; }
  }
  streetAt(lat, lng) {
    const w = this.getWorld(); if (!w) return '';
    const n = w.index.nearest(lat, lng, 5);
    return n && n.dist < 400 ? n.data[3] : '';
  }
  chooseHospital(lat, lng) {
    const hs = this.s.hospitals;
    const near = (list) => list.reduce((b, h) => (hav(lat, lng, h.lat, h.lng) < hav(lat, lng, b.lat, b.lng) ? h : b), list[0]);
    const any = near(hs), er = hs.filter((h) => h.emergency);
    if (!er.length) return any;
    // Prefer an emergency (A&E) hospital, but never one that is far further away than the closest hospital.
    const e = near(er);
    return hav(lat, lng, e.lat, e.lng) <= hav(lat, lng, any.lat, any.lng) * 1.5 + 1000 ? e : any;
  }
  /** The building a vehicle is currently posted at: its base unless it is on temporary cover somewhere else. */
  postOf(res) { return this.s.stations.find((x) => x.id === (res.postId || res.stationId)) || this.station(res); }
  station(res) { return this.s.stations.find((x) => x.id === res.stationId) || this.s.stations[0]; }
  incidentOf(res) { return res.incidentId ? this.s.incidents.find((i) => i.id === res.incidentId) : null; }
  // Only one banner shows at a time: a new one replaces the one before it. Crew emergencies are not banners of this kind.
  banner(b) {
    const secs = this.s.settings?.notifications?.bannerSeconds ?? 10;
    this.s.banners = [{ id: Date.now() + Math.random(), at: Date.now(), ttl: secs * 1000, ...b }];
  }
  // Routes an alert the way the player chose: a banner in the top bar, a toast bottom right, or nothing.
  // The same event for the same incident or resource is not repeated within five seconds, and bursts of toasts are combined.
  callEnded(c, outcome, incidentId = '') {
    const h = (this.s.calls.history ||= []);
    h.unshift({ id: c.id, number: c.number, at: Date.now(), startedAt: c.createdAt, outcome, incidentId, nature: (c.truth && c.truth.group && this.groupSpec(c.truth.group) ? this.groupSpec(c.truth.group).label : '') });
    if (h.length > 100) h.length = 100;
  }
  alert(kind, p = {}) {
    const s = this.s, n = s.settings?.notifications || {}, def = NEV.find((e) => e.key === kind);
    const mode = (n.events && n.events[kind] && n.events[kind].mode) || (def && def.mode) || 'toast';
    if (mode === 'off') return;
    const now = Date.now();
    if (!p.silent) {
      const seen = (this._seen ||= new Map()), key = `${kind}|${p.incidentId || p.callsign || p.text || ''}`;
      if (seen.get(key) > now - 5000) return;
      seen.set(key, now); if (seen.size > 300) for (const [k, t] of seen) if (t < now - 10000) seen.delete(k);
    }
    if (!p.silent) {
      const log = (s.notifLog ||= []);
      log.unshift({ id: now + Math.random(), at: now, kind, label: def ? def.label : kind, mode, text: [p.title, p.text].filter(Boolean).join(' · ') });
      if (log.length > 150) log.length = 150;
    }
    if (mode === 'banner') {
      if (def && def.ack && !p.silent) {
        s.pinned = [...(s.pinned || []).filter((x) => !(x.kind === kind && x.incidentId === p.incidentId && x.callsign === p.callsign)), { id: now + Math.random(), at: now, kind, acked: false, ...p }];
        return;
      }
      this.banner({ kind, ...p }); return;
    }
    if (n.toastsEnabled === false) return;
    const secs = n.toastSeconds ?? 6;
    const list = (s.toasts || []).slice(), last = list.find((t) => t.kind === kind && now - t.at < 3000 && !t.silent && !p.silent);
    if (last) { last.count = (last.count || 1) + 1; last.at = now; last.text = `${last.first} (+${last.count - 1} more)`; s.toasts = list; return; }
    const text = p.text || p.title || '';
    s.toasts = [...list, { id: now + Math.random(), at: now, ttl: secs * 1000, kind, ...p, text, first: text }].slice(-5);
  }
  changeCategory(inc, n, o = null) {
    const old = inc.category; if (n === old) return;
    inc.category = n; inc.required = this.requiredResources(inc);
    const up = n < old; this.tl(inc, `Category ${up ? 'raised' : 'lowered'} from ${old} to ${n}`);
    if (up && n === 1) setImmediate(() => this.c1Consider(inc));
    const text = `${inc.id} · Category ${old} → ${n}`;
    if (o) this.alert(o.kind, { title: o.title, text: o.text || text, incidentId: inc.id });
    else if (up) this.alert(n === 1 ? 'catCritical' : 'catChange', { title: n === 1 ? 'INCIDENT RAISED TO CATEGORY 1' : 'CATEGORY CHANGE', text, incidentId: inc.id });
    else this.alert('catDown', { text: `${inc.id} lowered · Category ${old} → ${n}`, incidentId: inc.id });
  }
  addFlag(inc, f) { inc.details = inc.details || {}; inc.details.flags = inc.details.flags || []; if (!inc.details.flags.includes(f)) inc.details.flags.push(f); }
  dropFlag(inc, f) { if (inc.details && inc.details.flags) inc.details.flags = inc.details.flags.filter((x) => x !== f); }
  // Things that happen to the board over time: outages, demand changes, deteriorating patients and the like.
  tickEvents(dtReal) {
    const s = this.s, sim = s.clock.sim, now = Date.now();
    this.tickShifts(); this.tickCondition(dtReal); this.tickSsp();
    this.updateHospitalQueues(); HOSP.tick(s.hospitals, sim, dtReal, (k, p) => this.alert(k, p));
    // Resolve pinned alerts that no longer apply.
    const holdUntilAck = (s.settings?.notifications || {}).ackMode === 'manual';
    s.pinned = (s.pinned || []).filter((p) => {
      const inc = p.incidentId ? s.incidents.find((i) => i.id === p.incidentId) : null;
      let live = true;
      if (p.kind === 'unassigned') live = !!inc && inc.status === 'UNALLOCATED' && inc.category === 1;
      else if (p.kind === 'backup') live = !!inc && inc.status !== 'CLEARED' && s.resources.filter((r) => r.incidentId === inc.id).length <= (p.baseCount || 0);
      else if (p.kind === 'dispatchDown') live = !!s.outage && now < s.outage;
      return live || (holdUntilAck && !p.acked);
    });
    // A waiting patient who gets much worse.
    for (const inc of s.incidents) {
      if (inc.detAt && sim >= inc.detAt) { inc.detAt = 0; if (!inc.firstArrivalAt && inc.status !== 'CLEARED' && inc.category > 1 && inc.category < 5) { const old = inc.category; this.addFlag(inc, 'Clinical Update Received'); this.changeCategory(inc, 1, { kind: 'patientCritical', title: 'CRITICAL PATIENT UPDATE', text: `${inc.id} · deteriorating, Category ${old} → 1` }); this.log('bad', `Incident ${inc.id} patient deteriorating: now Category 1.`); } }
    }
    // Dispatch system disruption: rare, short, and allocation is unavailable while it lasts.
    if (s.outage && now >= s.outage) { s.outage = 0; this.alert('restored', { text: 'Dispatch connection restored.' }); this.log('info', 'Dispatch connection restored.'); }
    else if (!s.outage && s.rules.outages !== false && Math.random() < dtReal / 1000 / 7200) { s.outage = now + rnd(25, 50) * 1000; this.alert('dispatchDown', { title: 'DISPATCH SYSTEM DISRUPTION', text: 'Allocation unavailable' }); this.log('bad', 'Dispatch system disruption: allocation unavailable.'); }
    // Many emergency incidents waiting at once.
    const hot = s.incidents.filter((i) => i.status === 'UNALLOCATED' && i.category <= 2).length;
    if (!s.criticalIncident && hot >= 6) { s.criticalIncident = true; this.alert('criticalIncident', { title: 'CRITICAL INCIDENT DECLARED', text: `${hot} emergency incidents waiting` }); this.log('bad', 'Critical incident declared.'); }
    else if (s.criticalIncident && hot <= 2) s.criticalIncident = false;
    // Demand level follows the number of unallocated incidents and is announced once it has held for 15 seconds.
    this.tickDemand(now);
    // Vehicles returning to availability.
    const prev = (this.prevSt ||= new Map());
    for (const r of s.resources) {
      const p = prev.get(r.callsign);
      if (p && p !== r.status && (r.status === 'CLEAR' || r.status === 'AVAILABLE') && !['CLEAR', 'AVAILABLE', 'AT POST', 'MEAL BREAK'].includes(p)) this.alert('clear', { text: `${r.callsign} is ${r.status === 'CLEAR' ? 'clear' : 'available'}.`, callsign: r.callsign });
      prev.set(r.callsign, r.status);
    }
  }
  // Crews on scene sometimes ask for something.
  sceneEvents(res, inc) {
    const r = Math.random();
    if (r < 0.03) { this.addFlag(inc, 'Scene Unsafe'); this.addFlag(inc, 'Police Assistance Required'); this.tl(inc, `${res.callsign} reported the scene unsafe`); this.alert('sceneUnsafe', { title: 'SCENE UNSAFE', text: `${res.callsign} · ${inc.id}`, incidentId: inc.id, callsign: res.callsign }); }
    else if (r < 0.055) { this.tl(inc, `${res.callsign} requested immediate backup`); this.alert('backup', { title: 'IMMEDIATE BACKUP REQUIRED', text: `${res.callsign} · ${inc.id}`, incidentId: inc.id, callsign: res.callsign, baseCount: this.s.resources.filter((x) => x.incidentId === inc.id).length }); inc.required = Math.min(4, (inc.required || 1) + 1); }
    else if (r < 0.135) { inc.required = Math.min(4, (inc.required || 1) + 1); this.tl(inc, `${res.callsign} requested another resource`); this.alert('extraResource', { text: `${res.callsign} requests another resource at ${inc.id}.`, incidentId: inc.id, callsign: res.callsign }); }
  }
  // Puts the game clock back in step with real UK time (after a pause, or after running faster than real time).
  resync() { const c = this.s.clock; const now = Date.now(); shiftTimes(this.s, now - c.sim, c.sim); c.sim = now; }
  /** How many vehicles a job needs: it depends on what is wrong, not just the category. */
  requiredResources(inc) {
    const stem = String(inc.groupId || '').replace(/-c[1-6]$/, ''), nativeCat = Number((String(inc.groupId || '').match(/-c([1-6])$/) || [])[1]) || 0;
    let n = inc.code === 'CA1' || /cardiac arrest/i.test(inc.complaint || '') ? 2 : (REQUIRED_BY_GROUP[stem] ?? 1);
    if (nativeCat && nativeCat !== inc.category && inc.category === 1) n = Math.max(n, 2);          // upgraded by hand to a Category 1
    if (((inc.details && inc.details.flags) || []).includes('Multiple Casualties')) n += 1;
    return Math.max(1, Math.min(4, n));
  }
  // How long the job takes on scene, 5 to 30 minutes: harder categories and more resources required mean longer.
  sceneMinutes(inc) {
    const w = { 1: 0.45, 2: 0.35, 3: 0.2, 4: 0.1, 5: 0.1 }[inc.category] || 0.2;
    const req = inc.required || this.requiredResources(inc);
    const c = Math.max(0, Math.min(1, w + 0.25 * (req - 1) + (Math.random() - 0.5) * 0.3));
    return 5 + c * 25;
  }
  tl(inc, text) { if (!inc) return; (inc.timeline ||= []).push({ t: this.s.clock.sim, text }); if (inc.timeline.length > 80) inc.timeline.shift(); }
  log(kind, text) {
    const e = this.s.events; e.unshift({ id: (e[0]?.id || 0) + 1, t: this.s.clock.sim, kind, text });
    if (e.length > 40) e.length = 40;
  }

  // ---------- main tick (called once a second) ----------
  tick(dtReal) {
    const c = this.s.clock;
    c.real = Date.now();
    this.s.banners = this.s.banners.filter((b) => c.real - b.at < b.ttl);
    this.s.toasts = (this.s.toasts || []).filter((b) => c.real - b.at < b.ttl);
    // The notification history clears anything older than 5 minutes by itself.
    if (this.s.notifLog && this.s.notifLog.length && c.real - this.s.notifLog[this.s.notifLog.length - 1].at >= 300000) this.s.notifLog = this.s.notifLog.filter((n) => c.real - n.at < 300000);
    this.syncCallAreas();
    if (c.paused) return;
    c.sim += dtReal;
    if (this.s.setup) return;      // nothing runs until the first station is placed
    this.tickN++;
    this.generateCalls(dtReal / 1000);
    this.tickCallbacks();
    this.tickEvents(dtReal);
    this.expireCalls();
    this.moveResources();
    this.tickFire(c.sim);   // runs for fire and police incidents
    this.tickCustody();
    this.progressResources();
    this.syncIncidents();
    if (this.tickN % 3 === 0) this.updateLocations();
  }

  // ---------- calls ----------
  /** Call areas follow the stations: a circle of calls around each one, so a new station soon gets calls of its own. */
  syncCallAreas() {
    if (!this.live || !this.live.setAnchors) return;
    const km = Math.max(2, Math.min(25, (this.s.rules.coverage || {}).areaKm || 6));
    const sig = km + '|' + this.s.stations.map((t) => `${t.id}:${t.lat.toFixed(4)},${t.lng.toFixed(4)}`).join(';');
    if (sig === this._areaSig) return;
    this._areaSig = sig;
    this.live.setAnchors(this.s.stations.map((t) => ({ lat: t.lat, lng: t.lng, r: km })));
  }
  generateCalls(dtSimSec) {
    const cg = this.s.calls;
    if (cg.autoTaking) { this.generateFireCalls(dtSimSec); this.generatePoliceCalls(dtSimSec); this.generateAutoCalls(dtSimSec); return; }   // Auto Call Taking makes fire incidents directly
    if (!(cg.mode === 'auto' || cg.backgroundAuto)) return;
    let lambda = this.rate() * dtSimSec / 3600;
    while (lambda > 0) { if (Math.random() < Math.min(1, lambda)) this.spawnCall(); lambda -= 1; }
    // Fire calls ring in alongside the ambulance ones, only once a fire station that takes calls is owned.
    if (this.fireOwned()) { let lf = this.rate() * dtSimSec / 3600 * 0.35; while (lf > 0) { if (Math.random() < Math.min(1, lf)) this.spawnCall('fire'); lf -= 1; } }
  }
  spawnCall(service = 'ambulance') {
    const cg = this.s.calls;
    if (cg.queue.filter((c) => c.state === 'ringing').length >= cg.maxRinging) return null;
    const d = new Date(this.s.clock.sim);
    const code = `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${d.getFullYear()}`;
    const call = {
      id: `CALL/${code}/${String(cg.seq++).padStart(4, '0')}`,
      number: '07' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'),
      createdAt: Date.now(), state: 'ringing',
    };
    if (service === 'fire' && this.fireOwned()) {
      const ft = this.pickFireType();
      if (ft) {
        cg.queue.push(call); call.pretruth = this.fireCallTruth(ft);
        this.addressNow({ group: ft.id }).then((a) => { call.pre = a; }).catch(() => {});
        return call;
      }
    }
    cg.queue.push(call);
    // Work out where this call is from now, in the background, so it is ready when the call is answered.
    call.pretruth = this.newTruth();   // decided now, so the caller's location can suit what is wrong (collisions happen on main roads)
    const open = this.s.incidents.filter((i) => i.status !== 'CLEARED');
    if (open.length && Math.random() < 0.05 && !this.roadKind(call.pretruth.group)) { const o = pick(open); call.pre = { text: o.location, lat: o.lat, lng: o.lng }; }
    else this.addressNow(call.pretruth).then((a) => { call.pre = a; }).catch(() => {});
    return call;
  }
  // A caller who has waited a while may ring back about their incident.
  tickCallbacks() {
    const s = this.s, sim = s.clock.sim;
    for (const inc of s.incidents) {
      if (!inc.cbAt) continue;
      if (inc.status === 'CLEARED' || inc.firstArrivalAt) { inc.cbAt = 0; continue; }
      if (sim < inc.cbAt) continue;
      inc.cbAt = 0;
      const d = new Date(sim), code = `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${d.getFullYear()}`;
      const worse = Math.random() < 0.5;
      const fix = !worse && /^\d+/.test(String(inc.location)) && Math.random() < 0.3 ? String(Math.max(1, parseInt(inc.location, 10) + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 8)))) : '';
      const text = fix ? `I'm sorry, I gave you the wrong house number earlier. It's actually number ${fix}. Nothing else has changed.` : worse
        ? pick(["I called earlier and things have got worse. The patient looks paler, is struggling more and I'm really frightened. Where is the ambulance?", "The patient is deteriorating now, they're a lot worse than when I first rang. Please hurry!", "It's me again. Something has changed, the patient is much worse and I don't know what to do."])
        : pick(["I'm ringing back because nobody has arrived yet. The patient is about the same, but I'm worried. How long will it be?", "Just checking an ambulance is on its way, the patient is no different but we've been waiting a long time.", "No change here, but I wanted to make sure you haven't forgotten us."]);
      this.alert('callback', { title: 'CALLER RINGING BACK', text: inc.id, incidentId: inc.id });
      s.calls.queue.push({ id: `CALL/${code}/${String(s.calls.seq++).padStart(4, '0')}`, number: inc.callerNumber || '07' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'), createdAt: Date.now(), state: 'ringing', callback: { incidentId: inc.id, worse, text, fix } });
    }
  }
  expireCalls() {
    const cg = this.s.calls, now = Date.now();
    const keep = [];
    for (const c of cg.queue) {
      if (c.state === 'ringing' && c.callback && now - c.createdAt > cg.ringTimeoutSec * 1000) { this.log('bad', `A caller rang back about incident ${c.callback.incidentId} and was not answered.`); this.alert('callMissed', { text: `A caller rang back about ${c.callback.incidentId} and was not answered.` }); }
      else if (c.state === 'ringing' && now - c.createdAt > cg.ringTimeoutSec * 1000) { this.callEnded(c, 'Abandoned (unanswered)'); this.s.stats.callsAbandoned++; this.log('bad', `Call ${c.number} was abandoned before it was answered.`); this.alert('callMissed', { text: `Call ${c.number} was abandoned before it was answered.` }); }
      else keep.push(c);
    }
    cg.queue = keep;
  }

  // Puts a question to the caller and writes their reply into the transcript.
  async askQ(c, key) {
    if (c.t.asked[key]) return { ok: true };
    const BK = TRI.BANK; let ask, r;
    if (BK.core[key] && key !== 'bridge' && key !== 'advice') {
      ask = BK.core[key].ask;
      let addrText = '';
      if (key === 'address') { try { c.pre = c.pre || await this.addressNow(c.truth); } catch {} addrText = (c.pre && c.pre.text) || 'near Dartford'; }
      r = TRI.coreReply(c, key, addrText);
    } else {
      const [gid, qid] = key.split('.'); const g = TRI.group(gid); const q = g && g.questions.find((x) => x.id === qid); if (!q) return { ok: false };
      ask = q.ask; r = TRI.conditionReply(c, gid, qid);
    }
    c.transcript.push({ who: 'me', text: ask }, { who: 'caller', text: r.text });
    c.t.asked[key] = true; if (r.value != null) c.t.said[key] = r.value;
    return { ok: true };
  }

  // ---------- incidents ----------
  // Builds the incident for a call that has been triaged (by the player, or by Auto Call Taking).
  incidentFromCall(c, addr, f = {}) {
    const g = TRI.group(c.truth.group);
    const age = c.truth.patient.age;
    const inc = this.createIncident({
      category: c.disposition.category, addr: { ...addr, text: f.address || addr.text }, complaint: c.disposition.label,
      patient: { name: f.name || 'Unknown', age }, callerNumber: c.number,
      details: {
        callType: g ? g.label : 'Unknown', nocCode: g ? g.code : '', nocDesc: g ? g.desc : '', flags: TRI.flags(c), callerName: c.truth.callerName, callerType: c.truth.hcp ? `Healthcare Professional (${c.truth.hcp.role}, ${c.truth.hcp.org})` : `Member of Public (${c.truth.rel === 'stranger' ? 'passer-by' : c.truth.rel === 'pupil' ? 'teacher' : c.truth.rel})`, description: f.happened || c.t.said.happened || '', when: c.t.said.when || 'Just now',
        dob: f.dob || '', patients: 1, people: c.t.said.people === 'Yes' ? 3 : 1, ageGroup: age < 1 ? 'Infant' : age < 16 ? 'Child' : age < 65 ? 'Adult' : 'Elderly', hazards: f.hazards || '',
        disposition: { code: c.disposition.code, label: c.disposition.label, rationale: c.disposition.rationale },
        transcript: c.transcript, handledSec: Math.round((Date.now() - (c.answeredAt || Date.now())) / 1000),
      },
    });
    inc.callAt = c.answeredSim || inc.callAt;
    inc.groupId = c.truth.group;
    return inc;
  }

  createIncident({ category, addr, complaint, patient, callerNumber, details = null, service = 'ambulance', linkedTo = null }) {
    const s = this.s, d = new Date(s.clock.sim);
    const code = `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${d.getFullYear()}`;
    const inc = {
      id: `${code}(${String(s.seq.incident++).padStart(4, '0')})`, category, location: addr.text, lat: addr.lat, lng: addr.lng,
      service, services: [service.toUpperCase()], status: 'UNALLOCATED', createdAt: s.clock.sim, complaint, patient, callerNumber,
      firstArrivalAt: 0, responseSec: 0, targetMet: null, outcome: null, conveyingBy: null, hospital: null, closedAt: 0,
      callTaker: s.operator?.id ? `Operator ${s.operator.id}` : 'Operator', timeline: [], details, callAt: s.clock.sim, linkedId: linkedTo,
      detAt: category > 1 && category < 5 && Math.random() < 0.07 ? s.clock.sim + s.rules.targets[category] * 1000 * rnd(0.3, 0.9) : 0,
      cbAt: category < 6 && Math.random() < 0.4 ? s.clock.sim + s.rules.targets[category] * 1000 * rnd(0.5, 1.1) : 0,
    };
    inc.required = this.requiredResources(inc);
    inc.need = HOSP.needOf(inc);
    this.tl(inc, `Incident ${inc.id} created as ${TRI.CAT_NAME[category]}`);
    // A duplicate means the same service was called twice. A fire and an ambulance at one address are different jobs.
    const dup = linkedTo ? null : s.incidents.find((o) => o.status !== 'CLEARED' && (o.service || 'ambulance') === service && hav(o.lat, o.lng, inc.lat, inc.lng) < 120 && s.clock.sim - o.createdAt < 60 * MIN);
    s.incidents.push(inc);
    if (dup) { this.tl(inc, `Possible duplicate of ${dup.id}`); this.tl(dup, `Possible duplicate: ${inc.id}`); inc.details = inc.details || {}; inc.details.duplicateOf = dup.id; this.alert('duplicate', { text: `Possible duplicate: ${inc.id} and ${dup.id}.`, incidentId: inc.id, incidentIds: [inc.id, dup.id] }); }
    if (!linkedTo) { this.earn(s.rules.creditsPerCall); s.stats.callsHandled++; }   // a linked incident came in on the same call
    if (category === 6) {
      // Category 5: an alternative community pathway. No ambulance is sent, so the incident is recorded and closed straight away.
      const path = details?.disposition?.pathway || 'Referred to an alternative community pathway.';
      inc.required = 0; inc.status = 'CLEARED'; inc.closedAt = s.clock.sim; inc.outcome = 'community'; inc.targetMet = null;
      this.tl(inc, `No ambulance response required. ${path}`); this.tl(inc, 'Incident closed: referred to community pathway');
      this.log('info', `Incident ${inc.id} created: Category 5, no ambulance response. Closed.`);
      return inc;
    }
    this.log('info', `Incident ${inc.id} created: ${TRI.CAT_NAME[category]}, ${addr.text}.`);
    // Never shows the address. Only a Category 1 says what it is.
    this.alert(category === 1 ? 'call1' : 'call', category === 1 ? { title: 'NEW CATEGORY 1 EMR CALL', incidentId: inc.id } : { title: 'NEW EMR CALL', incidentId: inc.id });
    if (category === 1) this.c1Consider(inc);
    return inc;
  }

  allocate(incidentId, callsigns) {
    const inc = this.s.incidents.find((i) => i.id === incidentId);
    if (!inc || inc.status === 'CLEARED') return { ok: false, error: 'That incident is closed.' };
    if (this.s.outage && Date.now() < this.s.outage) return { ok: false, error: 'Dispatch functions are unavailable. Please wait for the connection to return.' };
    let n = 0;
    for (const cs of callsigns) {
      const r = this.s.resources.find((x) => x.callsign === cs);
      if (!r || !(AVAILABLE.has(r.status) || r.status === 'OOS AVAILABLE')) continue;
      if ((r.service || 'ambulance') !== (inc.service || 'ambulance')) continue;   // a fire vehicle cannot be sent to an ambulance incident, or the other way round
      inc.keepOpen = false; this.tl(inc, `Resource ${r.callsign} allocated`);
      // The crew takes a few seconds to acknowledge and turn out before the vehicle goes mobile.
      const [lo, hi] = this.s.rules.mobileDelaySec || [5, 25];
      r.incidentId = inc.id; r.oosReason = ''; r.status = 'ALLOCATED'; r.dest = { lat: inc.lat, lng: inc.lng, kind: 'incident' };
      r.mobileAt = this.s.clock.sim + rnd(lo, hi) * 1000 + this.onCallDelayMs(r); r.clearSince = 0; r.preBreak = null;
      this.routes.delete(r.callsign); r.routeLine = null; r.etaAt = 0; r.routing = 0;
      n++;
    }
    if (n && !inc.dispatchedAt) inc.dispatchedAt = this.s.clock.sim;
    if (n) { this.log('info', `${callsigns.join(', ')} allocated to ${inc.id}.`); this.alert('allocated', { text: `${callsigns.join(', ')} allocated to ${inc.id}.`, incidentId: inc.id }); }
    this.syncIncidents();
    return { ok: n > 0, error: n ? null : 'None of those vehicles are available.' };
  }

  // Finished at hospital: the crew show as CLEAR (available) where they are, until the dispatcher sends them somewhere.
  goClear(res) {
    res.clearSince = this.s.clock.sim;
    this.tl(this.incidentOf(res), `Resource ${res.callsign} completed handover and is clear`);
    this.log('info', `${res.callsign} is clear at ${res.hospitalName || 'hospital'}.`);
    res.status = 'CLEAR'; res.incidentId = null; res.dwellUntil = 0; res.dest = null;
    this.routes.delete(res.callsign); res.routeLine = null; res.etaAt = 0;
  }

  nearestStation(res) {
    let best = null, bd = Infinity;
    for (const st of this.s.stations) { if (SVCS.stationService(st) !== (res.service || 'ambulance')) continue; const d = hav(res.lat, res.lng, st.lat, st.lng); if (d < bd) { bd = d; best = st; } }
    return best || this.station(res);
  }

  // Sends a vehicle to a post. After a job that is its home station; a free vehicle going back by choice uses the nearest post.
  sendHome(res, { nearest = false, station = null } = {}) {
    const st = station || (nearest ? this.nearestStation(res) : this.station(res));
    res.status = 'TO POST'; res.incidentId = null; res.dwellUntil = 0; res.mobileAt = 0; res.clearSince = 0; res.preBreak = null;
    res.dest = { lat: st.lat, lng: st.lng, kind: 'post', stationId: st.id };
    this.routes.delete(res.callsign); res.routeLine = null; res.etaAt = 0; res.routing = 0;
    this.plan(res);
  }

  startBreak(res) {
    const sim = this.s.clock.sim;
    res.preBreak = res.status === 'AT POST' || res.status === 'CLEAR' || res.status === 'AVAILABLE' ? res.status : 'AT POST';
    res.status = 'MEAL BREAK'; res.breakUntil = sim + (this.s.rules.mealBreakMin || 30) * MIN; res.mealTaken = true; res.dest = null;
    this.log('info', `${res.callsign} is on a meal break.`);
    this.alert('mealStart', { text: `${res.callsign} has started its meal break.`, callsign: res.callsign });
  }
  // A crew coming off its meal break is Available, whatever it was before.
  endBreak(res) {
    res.status = 'AVAILABLE'; res.preBreak = null; res.breakUntil = 0; res.clearSince = 0;
    this.log('info', `${res.callsign} is back from its meal break.`);
    this.alert('mealEnd', { text: `${res.callsign} has finished its meal break and is available.`, callsign: res.callsign });
  }

  /** Manual status changes by the dispatcher. `to` is the status the vehicle ends up in (TO POST = return to nearest post). */
  setStatus(callsign, to, stationId = null, reason = '') {
    const r = this.s.resources.find((x) => x.callsign === callsign); if (!r) return { ok: false, error: 'Unknown vehicle.' };
    const ALLOW = {
      'AT POST': ['TO POST', 'AVAILABLE', 'MEAL BREAK', 'OOS AVAILABLE', 'OOS UNAVAILABLE', 'END OF SHIFT', 'CREW EMERGENCY'],
      'TO POST': ['TO POST', 'AVAILABLE', 'CREW EMERGENCY'],
      'CLEAR': ['TO POST', 'AVAILABLE', 'MEAL BREAK', 'CREW EMERGENCY'],
      'AVAILABLE': ['TO POST', 'MEAL BREAK', 'CREW EMERGENCY'],
      'MEAL BREAK': ['RECALL'],
      'OOS AVAILABLE': ['OOS UNAVAILABLE', 'AT POST'], 'OOS UNAVAILABLE': ['OOS AVAILABLE', 'AT POST'],
      'END OF SHIFT': ['AVAILABLE'], 'CREW EMERGENCY': ['AVAILABLE', 'CLEAR'],
    };
    if (to === 'END OF SHIFT' && !this.shiftsOn()) return { ok: false, error: 'Resource shifts are switched off in Settings.' };
    const ok = (BUSY.has(r.status) ? ['CREW EMERGENCY'] : ALLOW[r.status] || []).includes(to);
    if (!ok) return { ok: false, error: `${callsign} cannot change from ${r.status} to ${to}.` };
    if (to === 'OOS AVAILABLE' || to === 'OOS UNAVAILABLE') { if (!(OOS_REASONS[to] || []).includes(reason)) return { ok: false, error: 'Choose a reason for going out of service.' }; }
    const sim = this.s.clock.sim;
    if (r.status === 'END OF SHIFT' && to === 'AVAILABLE' && (r.offDuty || sim >= r.shiftEnd)) return { ok: false, error: `${callsign} has no crew on duty. The next crew signs on at ${ECON.hhmm((ECON.nextStart(r, sim) || { start: sim }).start)}.` };
    r.oosReason = (to === 'OOS AVAILABLE' || to === 'OOS UNAVAILABLE') ? reason : '';
    const stopMoving = () => { this.routes.delete(r.callsign); r.routeLine = null; r.etaAt = 0; r.routing = 0; r.dest = null; };
    if (to === 'TO POST') {
      const chosen = stationId && this.s.stations.find((x) => x.id === stationId);
      if (stationId && !chosen) return { ok: false, error: 'That post no longer exists.' };
      if (chosen && SVCS.stationService(chosen) !== (r.service || 'ambulance')) return { ok: false, error: 'A vehicle can only be sent to a building of its own service.' };
      this.sendHome(r, { nearest: true, station: chosen || null }); return { ok: true };
    }
    if (to === 'MEAL BREAK') { this.startBreak(r); return { ok: true }; }
    if (to === 'RECALL') { this.endBreak(r); return { ok: true }; }
    if (to === 'CREW EMERGENCY') {
      const inc = this.incidentOf(r);
      if (inc) { if (inc.conveyingBy === r.callsign) inc.conveyingBy = null; inc.keepOpen = true; this.tl(inc, `Resource ${r.callsign} reported a crew emergency and is no longer attending`); }
      r.incidentId = null; r.dwellUntil = 0; r.mobileAt = 0; stopMoving(); r.status = 'CREW EMERGENCY'; r.emergencyAck = false;
      this.log('bad', `CREW EMERGENCY: ${r.callsign}.`); this.syncIncidents(); return { ok: true };
    }
    if (r.status === 'CREW EMERGENCY' && (to === 'CLEAR' || to === 'AVAILABLE')) this.alert('alertCancelled', { title: 'EMERGENCY ALERT CANCELLED', text: `${r.callsign} · crew emergency resolved`, callsign: r.callsign });
    if (to === 'CLEAR') { r.status = 'CLEAR'; r.clearSince = sim; this.log('info', `${r.callsign} crew emergency resolved. Clear.`); return { ok: true }; }
    if (to === 'AVAILABLE') { if (r.status === 'TO POST') stopMoving(); if (r.status === 'CREW EMERGENCY') { r.emergencyAck = true; this.log('info', `${r.callsign} crew emergency resolved.`); } r.status = 'AVAILABLE'; r.clearSince = 0; this.log('info', `${r.callsign} is available.`); return { ok: true }; }
    if (to === 'AT POST') { r.status = 'AT POST'; return { ok: true }; }
    r.status = to; this.log('info', `${r.callsign} is now ${to}${r.oosReason ? ' (' + r.oosReason + ')' : ''}.`); return { ok: true };
  }

  /** Adds credits and keeps a running total of everything earned (spending does not reduce it). */
  earn(n) { this.s.credits += n; this.s.stats.earned = (this.s.stats.earned || 0) + n; }

  // Releases a committed vehicle from its incident. It goes to Clear where it is and waits for its next instruction.
  standDown(callsign, reason = 'Stood down by dispatcher') {
    const r = this.s.resources.find((x) => x.callsign === callsign);
    if (!r || !BUSY.has(r.status)) return { ok: false, error: 'That vehicle is not committed to an incident.' };
    if (['TRANSPORTING', 'AT HOSPITAL', 'HANDOVER', 'AT CUSTODY', 'BOOKING IN'].includes(r.status)) return { ok: false, error: `${callsign} has a patient or prisoner on board and cannot be stood down or redirected.` };
    const inc = this.incidentOf(r);
    if (inc) {
      if (inc.conveyingBy === r.callsign) inc.conveyingBy = null;
      inc.keepOpen = !CLOSE_REASONS.has(reason);
      this.tl(inc, `Resource ${r.callsign} stood down (${reason})`);
    }
    r.mobileAt = 0;
    this.log('info', `${r.callsign} stood down${inc ? ' from ' + inc.id : ''}: ${reason}.`); this.alert('stoodDown', { text: `${r.callsign} stood down${inc ? ' from ' + inc.id : ''}.`, incidentId: inc ? inc.id : undefined });
    this.clearInPlace(r, null); this.syncIncidents(); return { ok: true };   // stood down: Clear, waiting where it is for its next instruction
  }

  setCategory(id, delta) {
    const inc = this.s.incidents.find((i) => i.id === id);
    if (!inc || inc.status === 'CLEARED') return { ok: false, error: 'That incident is closed.' };
    if (inc.service === 'fire') return this.fireSetGrade(inc, delta);
    if (inc.service === 'police') return this.policeSetGrade(inc, delta);
    const n = Math.max(1, Math.min(inc.category >= 5 ? 5 : 4, inc.category + delta));   // Urgent can be upgraded, but nothing is downgraded to Urgent
    if (n === inc.category) return { ok: false, error: n === 1 ? 'Already Category 1.' : n === 5 ? 'Already Urgent.' : 'Already Category 4.' };
    this.changeCategory(inc, n);
    return { ok: true, category: n };
  }

  closeIncident(id, reason) {
    const inc = this.s.incidents.find((i) => i.id === id);
    if (!inc || inc.status === 'CLEARED') return { ok: false, error: 'That incident is already closed.' };
    for (const r of this.s.resources.filter((x) => x.incidentId === id)) { this.tl(inc, `Resource ${r.callsign} released (incident closed)`); this.releaseResource(r); }
    inc.status = 'CLEARED'; inc.closedAt = this.s.clock.sim; inc.closeReason = reason || ''; inc.conveyingBy = null;
    if (!inc.firstArrivalAt) inc.cancelled = true;
    this.tl(inc, `Incident closed${reason ? ': ' + reason : ''}`);
    this.log('info', `Incident ${id} closed${reason ? ': ' + reason : ''}.`); this.alert('closed', { text: `Incident ${id} closed.` });
    return { ok: true };
  }

  cancelIncident(id) {
    const inc = this.s.incidents.find((i) => i.id === id);
    if (!inc || inc.firstArrivalAt) return { ok: false, error: 'This incident already has a vehicle at the scene.' };
    for (const r of this.s.resources.filter((x) => x.incidentId === id)) this.releaseResource(r);
    inc.status = 'CLEARED'; inc.closedAt = this.s.clock.sim; inc.cancelled = true; this.tl(inc, 'Incident cancelled');
    this.log('info', `Incident ${id} cancelled.`);
    return { ok: true };
  }

  // ---------- vehicle movement ----------
  plan(res) {
    if (!res.dest) return;
    const token = ++this.tok; res.routing = token;
    const from = [res.lat, res.lng], to = [res.dest.lat, res.dest.lng];
    this.router.route(from, to).then((r) => {
      if (res.routing !== token) return;
      res.routing = 0;
      const startSim = this.s.clock.sim;
      this.routes.set(res.callsign, { pts: r.pts, cum: r.cum, total: r.total, startSim, names: r.names || null });
      const sl = simplify(r.pts); const rt0 = this.routes.get(res.callsign); rt0.sl = sl; rt0.slCum = sl.idx.map((i) => r.cum[i]); res.routeLine = sl; res.etaAt = startSim + r.total * 1000;
      res.roadM = Math.round(pathLen(r.pts)); res.crowM = Math.round(hav(from[0], from[1], to[0], to[1]));
    }).catch(() => { if (res.routing === token) res.routing = 0; });
  }

  ensureDest(res) {
    const inc = this.incidentOf(res);
    if (res.status === 'MOBILE') {
      if (!inc || inc.status === 'CLEARED') { this.sendHome(res); return; }
      res.dest = { lat: inc.lat, lng: inc.lng, kind: 'incident' };
    } else if (res.status === 'TRANSPORTING') {
      // The destination is whatever the dispatcher confirmed. It can't be changed once the crew has left the scene.
      if (inc && inc.service === 'police') { res.dest = this.custodyDest(res, inc); if (!res.dest) { this.clearInPlace(res, inc); } return; }
      const h = (inc && inc.hospitalId && this.s.hospitals.find((x) => x.id === inc.hospitalId)) || this.chooseHospital(res.lat, res.lng);
      res.dest = { lat: h.lat, lng: h.lng, kind: 'hospital', name: h.name };
      if (inc) { inc.hospital = h.name; inc.hospitalId = h.id; }
    } else {
      const st = this.station(res); res.dest = { lat: st.lat, lng: st.lng, kind: 'post' };
    }
  }

  moveResources() {
    const sim = this.s.clock.sim;
    for (const res of this.s.resources) {
      if (!MOVING.has(res.status)) continue;
      if (!res.dest) { this.ensureDest(res); if (!res.dest) continue; }
      const rt = this.routes.get(res.callsign);
      if (!rt) { if (!res.routing) this.plan(res); continue; }
      const el = (sim - rt.startSim) / 1000;
      if (el >= rt.total) {
        const last = rt.pts[rt.pts.length - 1];
        res.lat = last[0]; res.lng = last[1];
        this.routes.delete(res.callsign); res.routeLine = null; res.etaAt = 0;
        this.arrive(res);
      } else {
        const p = posAt(rt, Math.max(0, el)); res.lat = p[0]; res.lng = p[1];
        if (rt.names) { let lo = 0, hi = rt.cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rt.cum[m] <= el) lo = m; else hi = m; } res.street = rt.names[lo] || res.street || ''; }
        // The drawn route is only what is still ahead of the vehicle, so it is 'eaten up' as it drives.
        if (rt.sl) { let k = 0; while (k < rt.slCum.length && rt.slCum[k] <= el) k++; res.routeLine = k >= rt.sl.length ? [[p[0], p[1]], rt.sl[rt.sl.length - 1]] : [[p[0], p[1]], ...rt.sl.slice(k)]; }
      }
    }
  }

  arrive(res) {
    const sim = this.s.clock.sim, inc = this.incidentOf(res);
    if (res.status === 'MOBILE') {
      if (!inc || inc.status === 'CLEARED') { this.sendHome(res); return; }
      if (inc.service === 'fire' || inc.service === 'police') { this.fireArrive(res, inc); return; }
      res.status = 'AT SCENE'; res.dest = null;
      // The whole crew on scene finishes together when the job does. Late arrivals still stay at least a couple of minutes.
      if (!inc.sceneEndsAt) { inc.sceneMin = this.sceneMinutes(inc); inc.sceneEndsAt = sim + inc.sceneMin * MIN * this.s.rules.timeScale; }
      res.dwellUntil = Math.max(inc.sceneEndsAt, sim + 2 * MIN * this.s.rules.timeScale);
      this.tl(inc, `Resource ${res.callsign} arrived at scene`);
      this.sceneEvents(res, inc);
      if (!inc.firstArrivalAt) {
        inc.firstArrivalAt = sim; inc.responseSec = Math.round((sim - inc.createdAt) / 1000);
        this.s.stats.respTotal = (this.s.stats.respTotal || 0) + inc.responseSec; this.s.stats.respCount = (this.s.stats.respCount || 0) + 1;
        inc.outcome = Math.random() < conveyChance(inc) ? 'convey' : 'treat';
        if (inc.outcome === 'convey' && res.type !== 'DCA') this.alert('transport', { text: `${res.callsign} requests transport at ${inc.id}.`, incidentId: inc.id, callsign: res.callsign });
        const target = this.s.rules.targets[inc.category];
        inc.targetMet = inc.responseSec <= target;
        const mm = Math.floor(inc.responseSec / 60), ss = String(inc.responseSec % 60).padStart(2, '0');
        if (inc.targetMet) {
          const bonus = this.s.rules.creditsPerTarget[inc.category]; this.earn(bonus); this.s.stats.targetsMet++;
          this.log('good', `${res.callsign} on scene at ${inc.id} in ${mm}:${ss}. Target met, +${bonus} credits.`); this.alert('targetMet', { text: `${res.callsign} on scene at ${inc.id} in ${mm}:${ss}. Target met, +${bonus} credits.`, incidentId: inc.id });
        } else {
          this.s.stats.targetsMissed++; { const pen = (ECON.CAT.economy.missedTarget[inc.category] || 0); if (pen) { this.s.credits = Math.max(0, this.s.credits - pen); inc.penalty = pen; } }
          this.log('bad', `${res.callsign} on scene at ${inc.id} in ${mm}:${ss}. Target missed${inc.penalty ? `, -${inc.penalty} credits` : ''}.`); this.alert('onScene', { text: `${res.callsign} on scene at ${inc.id} in ${mm}:${ss}. Target missed.`, incidentId: inc.id });
        }
      }
    } else if (res.status === 'TRANSPORTING' && inc && inc.service === 'police') {
      this.arriveAtCustody(res, inc);
    } else if (res.status === 'TRANSPORTING') {
      res.status = 'AT HOSPITAL'; res.dest = null; res.hospitalName = inc?.hospital || res.hospitalName || 'Hospital';
      res.hospitalId = inc?.hospitalId || res.hospitalId || null;
      this.tl(inc, `Resource ${res.callsign} arrived at ${res.hospitalName}`);
      this.arriveAtHospital(res, inc);
    } else if (res.status === 'TO POST') {
      const st = (res.dest && this.s.stations.find((x) => x.id === res.dest.stationId)) || this.station(res);
      res.postId = st.id;   // temporary cover only: the base building does not change
      res.status = 'AT POST'; res.dest = null; res.incidentId = null;
      res.lat = st.lat + (Math.random() - 0.5) * 0.0006; res.lng = st.lng + (Math.random() - 0.5) * 0.0006;
    }
  }

  progressResources() {
    const sim = this.s.clock.sim;
    const R = this.s.rules;
    for (const res of this.s.resources) {
      if (!res.shiftStart) res.shiftStart = sim - rnd(0, 90) * MIN;
      if (res.status === 'ALLOCATED') {
        const inc = this.incidentOf(res);
        if (!inc || inc.status === 'CLEARED') { this.sendHome(res); continue; }
        if (sim >= res.mobileAt) { res.status = 'MOBILE'; this.tl(inc, `Resource ${res.callsign} acknowledged and is now mobile`); this.plan(res); }
        continue;
      }
      if (res.status === 'MEAL BREAK') { if (sim >= res.breakUntil) this.endBreak(res); continue; }
      if (res.status === 'AT POST' && R.autoMealBreak && !res.mealTaken) {
        const len = (R.shiftHours || 12) * 60 * MIN, win = (R.mealWindowMin || 120) * MIN, open = res.shiftStart + (len - win) / 2;
        if (sim >= open && sim < open + win) { this.startBreak(res); continue; }
      }
      if (res.status === 'CLEAR' && R.autoReturn && R.autoReturn.enabled) {
        if (!res.clearSince) res.clearSince = sim;
        if (sim - res.clearSince >= (R.autoReturn.minutes || 10) * MIN) { this.log('info', `${res.callsign} has been idle and is returning to the nearest post.`); this.sendHome(res, { nearest: true }); continue; }
      }
      if (res.status === 'AT SCENE' && sim >= res.dwellUntil) this.finishScene(res);
      else if (res.status === 'AT HOSPITAL' && res.redirectTo && sim >= res.dwellUntil) this.redirectAfterRefusal(res);
      else if (res.status === 'AT HOSPITAL' && sim >= res.dwellUntil) { this.tl(this.incidentOf(res), `Resource ${res.callsign} began handover at ${res.hospitalName || 'hospital'}`); res.status = 'HANDOVER'; res.dwellUntil = sim + (this.s.rules.handoverDurMin ?? 3) * MIN * this.s.rules.timeScale; }
      else if (res.status === 'HANDOVER' && sim >= res.dwellUntil) this.goClear(res);
      else if (res.status === 'BOOKING IN' && sim >= res.dwellUntil) this.goClear(res);
    }
  }

  // The crew have finished assessing and treating. The dispatcher decides: transport to hospital, or discharge on scene.
  finishScene(res) {
    const inc = this.incidentOf(res); const sim = this.s.clock.sim;
    if (!inc) { this.releaseResource(res); return; }
    if (inc.service === 'fire') { this.fireFinishScene(res, inc); return; }
    if (inc.service === 'police') { this.policeFinishScene(res, inc); return; }
    if (!inc.decision) {
      inc.decision = 'pending'; inc.decisionAt = sim; inc.remindAt = sim + 5 * MIN;
      inc.need = inc.need || HOSP.needOf(inc);
      inc.crewAdvice = inc.outcome === 'convey' ? 'hospital' : 'discharge';
      this.tl(inc, `Resource ${res.callsign} completed assessment and treatment. Awaiting a transport decision`);
      this.addFlag(inc, 'Transport Decision Required');
      this.alert('transport', { title: 'TRANSPORT DECISION', text: `${res.callsign} has finished at ${inc.id}. Transport to hospital or discharge on scene?`, incidentId: inc.id, callsign: res.callsign });
    }
    if (inc.decision === 'pending') {
      res.dwellUntil = sim + 4000;      // keep waiting for the dispatcher
      if (sim >= inc.remindAt) { inc.remindAt = sim + 5 * MIN; this.alert('transport', { text: `${res.callsign} is still waiting for a transport decision at ${inc.id}.`, incidentId: inc.id, callsign: res.callsign }); }
      return;
    }
    if (inc.decision === 'discharge') { this.dischargeClear(res, inc); return; }
    // Transport to hospital: only a double crewed ambulance conveys.
    if (res.type === 'DCA' && !inc.conveyingBy) {
      if (!res.loadUntil) { res.loadUntil = sim + 90000; res.dwellUntil = res.loadUntil; this.tl(inc, `Resource ${res.callsign} is preparing the patient for transport`); return; }
      res.loadUntil = 0;
      inc.conveyingBy = res.callsign; res.status = 'TRANSPORTING'; res.dest = null;
      this.routes.delete(res.callsign); res.routing = 0; this.ensureDest(res); this.plan(res);
      this.tl(inc, `Resource ${res.callsign} conveying patient to ${inc.hospital || 'hospital'}`);
      this.log('info', `${res.callsign} conveying patient from ${inc.id} to ${inc.hospital || 'hospital'}.`); this.alert('transporting', { text: `${res.callsign} conveying patient from ${inc.id}.`, incidentId: inc.id });
    } else if (inc.conveyingBy || res.type === 'DCA') {
      this.clearInPlace(res, inc);       // the patient has gone with another vehicle: this crew is clear and waits where it is
    } else {
      // A single responder stays with the patient until a double crewed ambulance arrives to take them.
      if (!inc.dcaRequested) { inc.dcaRequested = true; this.tl(inc, 'Transport requires a double crewed ambulance. One has been requested'); this.alert('transport', { title: 'TRANSPORT VEHICLE REQUIRED', text: `${inc.id} needs a double crewed ambulance to convey the patient to ${inc.hospital || 'hospital'}.`, incidentId: inc.id, callsign: res.callsign }); }
      res.dwellUntil = sim + 5000;
    }
  }
  // Discharge on scene: the crews clear from the job and are available again.
  /** A crew with nothing left to do on scene goes to CLEAR and waits there for its next task. */
  clearInPlace(res, inc) {
    if (inc) { this.tl(inc, `Resource ${res.callsign} cleared from the incident`); this.log('info', `${res.callsign} is clear at ${inc.id}.`); }
    res.status = 'CLEAR'; res.incidentId = null; res.dwellUntil = 0; res.dest = null; res.clearSince = this.s.clock.sim; res.loadUntil = 0; res.mobileAt = 0; res.preBreak = null;
    this.routes.delete(res.callsign); res.routeLine = null; res.etaAt = 0; res.routing = 0;
  }
  /** An incident closed under this vehicle. Still travelling: send it to post. Already on scene: clear in place. */
  releaseResource(res) { if (res.status === 'AT SCENE') this.clearInPlace(res, null); else this.sendHome(res); }
  dischargeClear(res, inc) {
    const sim = this.s.clock.sim;
    this.tl(inc, `Resource ${res.callsign} discharged the patient on scene and cleared from the incident`);
    { const dc = ECON.CAT.economy.dischargeOnScene; if (!inc.dischargePaid) { inc.dischargePaid = true; this.earn(dc); this.log('good', `${res.callsign} discharged the patient on scene at ${inc.id} and is clear. +${dc} credits.`); } else this.log('info', `${res.callsign} discharged the patient on scene at ${inc.id} and is clear.`); }
    res.status = 'CLEAR'; res.incidentId = null; res.dwellUntil = 0; res.dest = null; res.clearSince = sim; res.loadUntil = 0;
    this.routes.delete(res.callsign); res.routeLine = null; res.etaAt = 0;
  }
  /** Dispatcher: discharge on scene. Crews clear in about a minute. */
  transportDischarge(incidentId) {
    const inc = this.s.incidents.find((i) => i.id === incidentId), sim = this.s.clock.sim;
    if (!inc || inc.status === 'CLEARED') return { ok: false, error: 'That incident is closed.' };
    if (inc.decision !== 'pending') return { ok: false, error: 'There is no transport decision waiting on this incident.' };
    inc.decision = 'discharge'; inc.decidedAt = sim; this.dropFlag(inc, 'Transport Decision Required');
    if (inc.crewAdvice === 'hospital') { inc.decisionNote = 'Discharged on scene although the crew advised hospital'; this.tl(inc, 'Note: the crew had advised hospital'); }
    this.tl(inc, 'Dispatcher authorised discharge on scene');
    this.log('info', `Incident ${inc.id}: discharge on scene authorised.`);
    for (const r of this.s.resources) if (r.incidentId === inc.id && r.status === 'AT SCENE') r.dwellUntil = sim + (45 + Math.random() * 30) * 1000;
    return { ok: true };
  }
  /** Dispatcher: transport to hospital, with the destination confirmed. */
  transportConfirm(incidentId, hospitalId, prealert) {
    const inc = this.s.incidents.find((i) => i.id === incidentId), sim = this.s.clock.sim;
    if (!inc || inc.status === 'CLEARED') return { ok: false, error: 'That incident is closed.' };
    if (inc.conveyingBy) return { ok: false, error: 'The patient is already on their way to hospital. The destination cannot be changed during transport.' };
    if (inc.decision !== 'pending' && inc.decision !== 'transport') return { ok: false, error: 'There is no transport decision waiting on this incident.' };
    const h = this.s.hospitals.find((x) => x.id === hospitalId);
    if (!h) return { ok: false, error: 'Unknown hospital.' };
    if (h.divertUntil > sim) return { ok: false, error: `${h.short} is on divert and closed to ambulance arrivals.` };
    inc.need = inc.need || HOSP.needOf(inc);
    this.dropFlag(inc, 'Transport Decision Required');
    inc.decision = 'transport'; inc.decidedAt = sim; inc.hospital = h.name; inc.hospitalId = h.id; inc.prealert = !!prealert; inc.wrongChoice = HOSP.suitability(h, inc.need, inc.category) === 'bad';
    this.tl(inc, `Dispatcher confirmed transport to ${h.name}`);
    if (prealert) this.tl(inc, `Pre-alert sent to ${h.name}`);
    this.log('info', `Incident ${inc.id}: transport to ${h.name} confirmed${prealert ? ' with a pre-alert' : ''}.`);
    for (const r of this.s.resources) if (r.incidentId === inc.id && r.status === 'AT SCENE') r.dwellUntil = sim;
    return { ok: true, hospital: h.name };
  }
  hospitalOf(inc) { return inc && inc.hospitalId ? this.s.hospitals.find((h) => h.id === inc.hospitalId) : null; }
  // A crew arrives at the hospital door: the wait depends on how busy it is, pre-alerts help, and the wrong hospital sends them on.
  arriveAtHospital(res, inc) {
    const sim = this.s.clock.sim, ts = this.s.rules.timeScale;
    const h = this.hospitalOf(inc), need = inc ? (inc.need || (inc.need = HOSP.needOf(inc))) : null;
    const suit = h && need ? HOSP.suitability(h, need, inc.category) : 'best';
    let wait = h ? HOSP.waitMinutes(h.load) : 3;
    if (suit === 'bad' && h && need) {
      // The patient stays here. The wrong choice costs credits and a longer handover while the hospital stabilises and re-triages them.
      wait += 4;
      this.s.credits = Math.max(0, this.s.credits - ECON.CAT.economy.wrongDestination);
      this.tl(inc, `${h.name} cannot provide ${need.label}. Patient stabilised on site. Handover delayed`);
      this.log('bad', `${res.callsign}: ${h.name} is not suited to ${need.label}. Handover delayed. -40 credits.`);
      this.alert('wrongDestination', { title: 'WRONG DESTINATION', text: `${h.short} is not suited to ${need.label.toLowerCase()}. ${res.callsign} handover delayed. -40 credits.`, incidentId: inc.id, callsign: res.callsign });
    }
    if (inc && !inc.transportPaid && h && need) { inc.transportPaid = true; const E = ECON.CAT.economy, c = suit === 'best' ? E.correctTransport : suit === 'ok' ? E.okTransport : 0; if (c) { this.earn(c); this.log('good', `${res.callsign}: correct destination at ${h.name}. +${c} credits.`); } }
    if (suit === 'ok') wait += 4;
    if (inc && inc.prealert) { wait *= 0.5; if (need && need.serious) { const pa = ECON.CAT.economy.preAlert; this.earn(pa); this.tl(inc, `Pre-alert received at ${res.hospitalName}. Team ready`); this.log('good', `${res.callsign}: pre-alert helped handover at ${res.hospitalName}. +${pa} credits.`); } }
    else if (need && need.serious) { wait += 3; this.tl(inc, `${res.hospitalName} had no pre-alert for a serious patient. Handover delayed`); }
    res.dwellUntil = sim + Math.max(1, wait) * MIN * ts;
  }
  redirectAfterRefusal(res) {
    const inc = this.incidentOf(res), alt = this.s.hospitals.find((h) => h.id === res.redirectTo);
    res.redirectTo = null;
    if (!inc || !alt) { this.goClear(res); return; }
    inc.hospital = alt.name; inc.hospitalId = alt.id; inc.prealert = false;
    res.status = 'TRANSPORTING'; res.dest = null; res.hospitalName = alt.name; res.dwellUntil = 0;
    this.routes.delete(res.callsign); res.routing = 0; this.ensureDest(res); this.plan(res);
    this.tl(inc, `Resource ${res.callsign} is conveying the patient on to ${alt.name}`);
  }
  updateHospitalQueues() {
    const sim = this.s.clock.sim;
    for (const h of this.s.hospitals) { h.level = HOSP.levelOf(h.load); h.diverted = h.divertUntil > sim; }
    // How well each hospital suits each patient who is waiting for a destination.
    for (const inc of this.s.incidents) {
      if (inc.status === 'CLEARED' || inc.conveyingBy || !(inc.decision === 'pending' || inc.decision === 'transport')) continue;
      inc.need = inc.need || HOSP.needOf(inc);
      inc.suit = Object.fromEntries(this.s.hospitals.map((h) => [h.id, HOSP.suitability(h, inc.need, inc.category)]));
    }
    for (const h of this.s.hospitals) h.queue = this.s.resources.filter((r) => r.hospitalId === h.id && (r.status === 'AT HOSPITAL' || r.status === 'HANDOVER')).map((r) => ({ callsign: r.callsign, status: r.status, until: r.dwellUntil }));
  }

  syncIncidents() {
    const sim = this.s.clock.sim;
    for (const inc of this.s.incidents) {
      if (inc.status === 'CLEARED') continue;
      const rs = this.s.resources.filter((r) => r.incidentId === inc.id);
      let st;
      if (rs.length === 0) st = inc.firstArrivalAt && !inc.keepOpen ? 'CLEARED' : 'UNALLOCATED';
      else if (rs.some((r) => r.status === 'TRANSPORTING')) st = 'CONVEYING';
      else if (rs.some((r) => r.status === 'AT HOSPITAL' || r.status === 'HANDOVER')) st = 'AT HOSPITAL';
      else if (rs.some((r) => r.status === 'AT CUSTODY' || r.status === 'BOOKING IN')) st = 'AT CUSTODY';
      else if (rs.some((r) => r.status === 'AT SCENE')) st = 'ON SCENE';
      else st = 'ALLOCATED';
      // Response24 and Scheduled Appointments wait quietly until they are due (see police.js, policeDueAt).
      const wasPending = !!inc.pending; inc.pending = st === 'UNALLOCATED' && !!inc.dueAt && sim < inc.dueAt;
      if (wasPending && !inc.pending && st === 'UNALLOCATED') { this.tl(inc, inc.slotStart ? 'Appointment is due soon. Now counted as unallocated' : 'Response24 job is nearly due. Now counted as unallocated'); this.alert('call', { title: 'NEW POLICE CALL', incidentId: inc.id }); }
      if (!inc.pending && !inc.firstArrivalAt && !inc.escalated && (sim - inc.createdAt) / 1000 > this.incTarget(inc) * 1.5) { inc.escalated = true; this.tl(inc, 'Incident escalated for urgent review'); this.alert('escalated', { title: 'INCIDENT ESCALATED', text: `${inc.id} · urgent review`, incidentId: inc.id }); }
      if (rs.length) inc.unassignedSent = false;
      else if (inc.category === 1 && !inc.firstArrivalAt && !inc.unassignedSent && sim - inc.createdAt > 60000) { inc.unassignedSent = true; this.alert('unassigned', { title: 'CRITICAL RESPONSE UNASSIGNED', text: inc.id, incidentId: inc.id }); }
      if (!inc.pending && !inc.firstArrivalAt && !inc.riskWarned && !inc.targetWarned && (sim - inc.createdAt) / 1000 > this.incTarget(inc) * 0.8) { inc.riskWarned = true; this.alert('targetRisk', { title: 'TARGET AT RISK', text: inc.id, incidentId: inc.id }); }
      if (!inc.pending && !inc.firstArrivalAt && !inc.targetWarned && (sim - inc.createdAt) / 1000 > this.incTarget(inc)) {
        inc.targetWarned = true; this.tl(inc, 'Response target missed'); this.alert('target', { title: 'TARGET MISSED', text: inc.id, incidentId: inc.id });
      }
      if (st === 'CLEARED' && inc.firstArrivalAt && (inc.category < 6 || inc.service !== 'ambulance') && !inc.rewarded && !inc.cancelled) { inc.rewarded = true; this.s.stats.completed = (this.s.stats.completed || 0) + 1; if (inc.hospital) this.s.stats.conveyed = (this.s.stats.conveyed || 0) + 1; else if (inc.service === 'ambulance') this.s.stats.notConveyed = (this.s.stats.notConveyed || 0) + 1; const c = ECON.CAT.economy.incidentComplete; this.earn(c); this.log('good', `Incident ${inc.id} completed. +${c} credits.`); }
      if (st === 'CLEARED') { inc.closedAt = sim; this.tl(inc, 'Incident closed'); this.log('info', `Incident ${inc.id} closed.`); }
      // Back on the Unallocated stack after having had a vehicle: alert again, exactly like a new call.
      if (st === 'UNALLOCATED' && inc.status && inc.status !== 'UNALLOCATED') {
        this.tl(inc, 'Returned to the Unallocated stack');
        this.alert(inc.category === 1 ? 'call1' : 'call', inc.category === 1 ? { title: 'NEW CATEGORY 1 EMR CALL', incidentId: inc.id } : { title: inc.service === 'fire' ? 'NEW FIRE CALL' : inc.service === 'police' ? 'NEW POLICE CALL' : 'NEW EMR CALL', incidentId: inc.id });
      }
      inc.status = st;
    }
    this.s.incidents = this.s.incidents.filter((i) => !(i.status === 'CLEARED' && sim - i.closedAt > 60 * MIN));
  }

  placeName(r) {
    for (const st of this.s.stations) if (hav(r.lat, r.lng, st.lat, st.lng) < 150) return st.name;
    for (const h of this.s.hospitals) if (hav(r.lat, r.lng, h.lat, h.lng) < 300) return h.name;
    return null;
  }
  // The vehicle's current road name only (never coordinates). Stations and hospitals are named when the vehicle is at one.
  updateLocations() {
    for (const r of this.s.resources) {
      if (r.status === 'AT POST' || r.status === 'OOS AVAILABLE' || r.status === 'OOS UNAVAILABLE' || r.status === 'END OF SHIFT') { r.locationText = this.postOf(r).name; r.street = ''; }
      else if (r.status === 'AT HOSPITAL' || r.status === 'HANDOVER' || r.status === 'AT CUSTODY' || r.status === 'BOOKING IN') r.locationText = r.hospitalName || (this.incidentOf(r)?.hospital) || 'Hospital';
      else r.locationText = this.placeName(r) || r.street || this.streetAt(r.lat, r.lng) || (this.incidentOf(r) ? this.streetOfText(this.incidentOf(r).location) : '') || '';
    }
  }
  // 'Overy Street, Dartford' -> 'Overy Street'; house numbers are dropped.
  streetOfText(t) { return String(t || '').split(',')[0].replace(/^\s*\d+[a-zA-Z]?\s+/, '').trim(); }

  // ---------- queries ----------
  async etaList(incidentId) {
    const inc = this.s.incidents.find((i) => i.id === incidentId); if (!inc) return [];
    const cands = this.s.resources.filter((r) => !NO_ALLOC.has(r.status) && r.incidentId !== incidentId && (r.service || 'ambulance') === (inc.service || 'ambulance'));
    if (!cands.length) return [];
    const full = this.router.etaFull ? await this.router.etaFull(cands.map((r) => [r.lat, r.lng]), [inc.lat, inc.lng]) : (await this.router.eta(cands.map((r) => [r.lat, r.lng]), [inc.lat, inc.lng])).map((sec) => ({ sec, dist: null }));
    const etas = full.map((f) => f.sec);
    return cands.map((r, i) => ({
      fits: inc.service !== 'ambulance' ? this.fireFits(inc, r) : null, callsign: r.callsign, type: r.type, station: r.station, status: r.status, busy: BUSY.has(r.status), oos: r.status === 'OOS AVAILABLE', incidentId: r.incidentId || null, locationText: r.locationText || '',
      etaSec: Math.round(etas[i]), distM: Math.round(hav(r.lat, r.lng, inc.lat, inc.lng)), roadM: full[i].dist == null ? null : Math.round(full[i].dist),
    })).sort((a, b) => (a.busy - b.busy) || a.etaSec - b.etaSec);
  }

  // Resolves any routes that are missing (after loading a save, or when map data arrives).
  bootstrap() {
    this.ensureAddresses();
    for (const r of this.s.resources) if (MOVING.has(r.status) && !this.routes.has(r.callsign) && !r.routing) { if (!r.dest) this.ensureDest(r); this.plan(r); }
    this.updateLocations();
  }
  replan() { this.routes.clear(); for (const r of this.s.resources) { r.routeLine = null; r.etaAt = 0; r.routing = 0; } this.bootstrap(); }

  // ---------- actions from the screens ----------
  async act(a) {
    const s = this.s;
    switch (a.type) {
      case 'SETTINGS_SET': {
        const { mapLayers, notifications, dispatch, resourcePrefs, cols, layoutCustom, ...rest } = a.patch;
        Object.assign(s.settings, rest);
        for (const [k, v] of Object.entries({ dispatch, resourcePrefs })) if (v) s.settings[k] = { ...(s.settings[k] || {}), ...v };
        if (notifications) {
          const n = s.settings.notifications || {};
          const evs = { ...(n.events || {}) }; for (const [k, v] of Object.entries(notifications.events || {})) evs[k] = { ...(evs[k] || {}), ...v };
          s.settings.notifications = { ...n, ...notifications, sounds: { ...(n.sounds || {}), ...(notifications.sounds || {}) }, events: evs };
        }
        if (mapLayers) s.settings.mapLayers = { ...s.settings.mapLayers, ...mapLayers };
        if (layoutCustom) s.settings.layoutCustom = { ...(s.settings.layoutCustom || {}), ...layoutCustom };
        // Column widths and hidden columns, kept per page (null removes a page's saved layout).
        if (cols) { const c = { ...(s.settings.cols || {}) }; for (const [k, v] of Object.entries(cols)) { if (v == null) delete c[k]; else c[k] = v; } s.settings.cols = c; }
        return { ok: true };
      }
      case 'RULES_SET': { const { targets, ...rest } = a.patch || {}; Object.assign(s.rules, rest); return { ok: true }; }   // response targets are set by the system
      case 'CLOCK_SET':
        if (a.paused != null) s.clock.paused = !!a.paused;     // game speed is fixed at real time
        s.clock.speed = 1;
        s.clock.real = Date.now();
        if (!s.clock.paused) this.resync();     // after a pause the clock is real UK time again
        return { ok: true };
      case 'CALL_MODE_SET': s.calls.mode = a.mode; return { ok: true };
      case 'CALL_CONFIG_SET': {
        const { auto, ...rest } = a.patch; Object.assign(s.calls, rest);
        if (auto) { const { quiet, surge, ...au } = auto; s.calls.auto = { ...s.calls.auto, ...au }; if (quiet) s.calls.auto.quiet = { ...(s.calls.auto.quiet || {}), ...quiet }; if (surge) s.calls.auto.surge = { ...(s.calls.auto.surge || {}), ...surge }; }
        return { ok: true };
      }
      case 'CALL_GENERATE': if (s.calls.autoTaking) return { ok: !!(await this.spawnAutoIncident()) }; return { ok: !!this.spawnCall(a.service === 'fire' || (!a.service && this.fireOwned() && Math.random() < 0.26) ? 'fire' : 'ambulance') };
      case 'CALL_EVENT': return this.callEvent(a.kind);
      case 'CALL_ANSWER': {
        const c = s.calls.queue.find((x) => x.id === a.id); if (!c) return { ok: false };
        if (c.callback && c.state !== 'active') { c.state = 'active'; c.answeredAt = Date.now(); return { ok: true }; }
        if (c.state !== 'active') {
          c.state = 'active'; c.answeredAt = Date.now(); c.answeredSim = s.clock.sim;
          c.truth = c.pretruth || this.newTruth(); delete c.pretruth;
          c.t = { rec: {}, asked: {}, said: {}, bridged: false, advised: false };
          if (this.fireOwned()) {
            // With a fire station, every call starts by finding out which service is needed.
            c.t.service = null;
            c.transcript = [{ who: 'me', text: require('../../src/shared/fire-calls.json').service.ask }, { who: 'caller', text: this.fireServiceLine(c.truth) }];
          } else {
            c.transcript = [{ who: 'caller', text: TRI.openingLine(c.truth) }];
            await this.askQ(c, 'breathing');       // the standard greeting is the first question
          }
        }
        return { ok: true };
      }
      case 'CALL_HOLD': { const c = s.calls.queue.find((x) => x.id === a.id); if (c) c.hold = !!a.hold; return { ok: !!c }; }
      case 'CALL_SERVICE': {
        const c = s.calls.queue.find((x) => x.id === a.id); if (!c || !c.t || c.t.service !== null) return { ok: false };
        const SC = require('../../src/shared/fire-calls.json').service, want = c.truth.service === 'fire' ? 'fire' : 'ambulance', got = a.service === 'fire' ? 'fire' : 'ambulance', name = { fire: 'Fire', ambulance: 'Ambulance' };
        if (got !== want) { c.transcript.push({ who: 'me', text: `${name[got]} service, what has happened?` }, { who: 'caller', text: pick(SC.wrong).replace(/\{svc\}/g, name[want]) }); return { ok: false, error: `The caller needs the ${name[want]} service.` }; }
        c.t.service = want; c.transcript.push({ who: 'me', text: SC.connect[want] });
        if (want === 'fire') c.transcript.push({ who: 'caller', text: pick(require('../../src/shared/fire-calls.json').types[c.truth.group].opening) });
        else { c.transcript.push({ who: 'caller', text: TRI.openingLine(c.truth) }); await this.askQ(c, 'breathing'); }
        return { ok: true };
      }
      case 'CALL_ASK': { const c = s.calls.queue.find((x) => x.id === a.id); if (!c || !c.truth || (c.t && c.t.service === null)) return { ok: false }; if (c.truth.service === 'fire') return this.fireAsk(c, String(a.qid)); return this.askQ(c, String(a.qid)); }
      case 'CALL_RECORD': {
        const c = s.calls.queue.find((x) => x.id === a.id); if (!c || !c.t) return { ok: false };
        c.t.rec[a.qid] = a.value;
        if (a.qid === 'breathing') await this.askQ(c, 'conscious');     // question 2 follows straight away
        return { ok: true };
      }
      case 'CALL_BRIDGE': {
        const c = s.calls.queue.find((x) => x.id === a.id); if (!c || !c.t) return { ok: false };
        if (!c.t.bridged) { c.t.bridged = true; c.transcript.push({ who: 'me', text: TRI.BANK.core.bridge }, { who: 'caller', text: 'Okay, just please hurry. What else do you need to know?' }); }
        return { ok: true };
      }
      case 'CALL_DISPOSE': { const c = s.calls.queue.find((x) => x.id === a.id); if (!c || !c.t) return { ok: false }; if (c.truth.service === 'fire') { c.t.determined = true; await this.fireSync(c); return { ok: true, disposition: c.disposition }; } c.disposition = TRI.dispose(c); return { ok: true, disposition: c.disposition }; }
      case 'CALL_ADVISED': { const c = s.calls.queue.find((x) => x.id === a.id); if (c && c.t && !c.t.advised) { c.t.advised = true; c.transcript.push({ who: 'me', text: c.disposition?.advice || '' }); } return { ok: !!c }; }
      case 'CALL_COMPLETE': {
        const c = s.calls.queue.find((x) => x.id === a.id); if (!c || !c.truth || c.busy) return { ok: false, error: 'This call cannot be completed.' };
        if (c.truth.service === 'fire') {
          if (!c.incidentId) return { ok: false, error: 'Ask for the address and what has happened first.' };
          await this.fireSync(c);
          const fi = s.incidents.find((i) => i.id === c.incidentId); if (fi && fi.details) { fi.details.transcript = c.transcript; fi.details.handledSec = Math.round((Date.now() - (c.answeredAt || Date.now())) / 1000); }
          this.callEnded(c, 'Incident created', c.incidentId);
          s.calls.queue = s.calls.queue.filter((x) => x.id !== a.id);
          return { ok: true, incidentId: c.incidentId };
        }
        if (!c.disposition) c.disposition = TRI.dispose(c);
        c.busy = true;
        const f = a.fields || {};
        let addr; try { addr = c.pre || await this.addressNow(c.truth); } catch (e) { c.busy = false; throw e; }
        const inc = this.incidentFromCall(c, addr, f);
        this.callEnded(c, 'Incident created', inc.id);
        s.calls.queue = s.calls.queue.filter((x) => x.id !== a.id);
        return { ok: true, incidentId: inc.id };
      }
      case 'CALL_CB_DONE': {
        const c = s.calls.queue.find((x) => x.id === a.id); if (!c || !c.callback) return { ok: false };
        const inc = s.incidents.find((i) => i.id === c.callback.incidentId);
        if (inc && inc.status !== 'CLEARED') {
          inc.details = inc.details || {}; inc.details.flags = inc.details.flags || [];
          if (!inc.details.flags.includes('Clinical Update Received')) inc.details.flags.push('Clinical Update Received');
          this.tl(inc, `Clinical update received from caller: ${c.callback.worse ? 'patient is getting worse' : 'no change, caller waiting'}.`);
          if (c.callback.worse && inc.category > 1) { this.changeCategory(inc, inc.category - 1); this.log('bad', `Incident ${inc.id} raised to Category ${inc.category} after a caller update.`); }
          else if (!c.callback.fix) this.alert('update', { text: `Clinical update logged on ${inc.id}.`, incidentId: inc.id });
          if (c.callback.fix) { inc.location = String(inc.location).replace(/^\d+/, c.callback.fix); this.tl(inc, `Location corrected: house number ${c.callback.fix}`); this.alert('location', { text: `${inc.id} location updated.`, incidentId: inc.id }); }
        }
        this.callEnded(c, 'Callback logged', c.callback.incidentId);
        s.calls.queue = s.calls.queue.filter((x) => x.id !== a.id);
        return { ok: true };
      }
      case 'CALL_DROP': { const c = s.calls.queue.find((x) => x.id === a.id); if (c) this.callEnded(c, 'Abandoned'); s.calls.queue = s.calls.queue.filter((c) => c.id !== a.id); return { ok: true }; }
      case 'CALL_QUICK_INCIDENT': {
        const c = s.calls.queue.find((x) => x.id === a.id); if (!c || c.busy) return { ok: false };
        c.busy = true;                       // a second click while this one is working does nothing
        const cat = Math.max(1, Math.min(4, a.category | 0));
        let addr; try { addr = c.pre || await this.addressNow(); } catch (e) { c.busy = false; throw e; }
        const inc = this.createIncident({
          category: cat, addr, complaint: pick(D.COMPLAINTS[cat]),
          patient: (() => { const age = 5 + Math.floor(Math.random() * 90); return { name: require('./names').person(Math.random() < 0.5 ? 'm' : 'f', age, new Date(this.s.clock.sim).getFullYear()).name, age }; })(), callerNumber: c.number,
        });
        this.callEnded(c, 'Incident created', inc.id);
        s.calls.queue = s.calls.queue.filter((x) => x.id !== a.id);
        return { ok: true, incidentId: inc.id };
      }
      case 'WORKSPACE_RESET': { const st = s.settings; st.cols = {}; delete st.stacksView; st.resourcePrefs = {}; st.stackOrder = null; st.mapLayers = { ...DEFAULT_SETTINGS_MAPLAYERS }; return { ok: true }; }
      case 'WORKSPACE_SAVE': {
        const st = s.settings, name = String(a.name || '').trim().slice(0, 40); if (!name) return { ok: false, error: 'Give the workspace a name.' };
        const list = (st.workspaces ||= []); if (list.length >= 12) return { ok: false, error: 'You can keep up to 12 saved workspaces. Delete one first.' };
        list.push({ id: 'ws' + Date.now().toString(36), name, savedAt: Date.now(), data: JSON.parse(JSON.stringify({ cols: st.cols || {}, stacksView: st.stacksView || null, resourcePrefs: st.resourcePrefs || {}, mapLayers: st.mapLayers || {}, stackOrder: st.stackOrder || null })) });
        return { ok: true };
      }
      case 'WORKSPACE_RESTORE': { const st = s.settings, w = (st.workspaces || []).find((x) => x.id === a.id); if (!w) return { ok: false, error: 'That workspace no longer exists.' }; const d = JSON.parse(JSON.stringify(w.data)); st.cols = d.cols; if (d.stacksView) st.stacksView = d.stacksView; else delete st.stacksView; st.resourcePrefs = d.resourcePrefs; st.mapLayers = d.mapLayers; st.stackOrder = d.stackOrder; return { ok: true }; }
      case 'WORKSPACE_DELETE': { const st = s.settings; st.workspaces = (st.workspaces || []).filter((x) => x.id !== a.id); return { ok: true }; }
      case 'SSP_ASSIGN': return this.sspAssign(a.callsign, a.postId);
      case 'SSP_CANCEL': return this.sspCancel(a.callsign);
      case 'SSP_PLAN': return this.sspPlan(a.planId);
      case 'SSP_CONFIG': return this.sspConfig(a);
      case 'CAT_SAVE': return this.catSave(a);
      case 'CAT_DELETE': return this.catDelete(a.id);
      case 'CAT_TOGGLE': return this.catToggle(a.id, a.enabled);
      case 'CAT_RESTORE_ONE': return this.catRestoreOne(a.id);
      case 'CAT_IMPORT': return this.catImport(a.data);
      case 'CAT_RESTORE': return this.catRestore();
      case 'SSP_PLAN_DELETE': return this.sspDeletePlan(a.id);
      case 'SETUP_STATION': { const r = await this.setupStation(a); this.ensureAddresses(); return r; }
      case 'SETUP_HOSPITAL': { const r = await this.setupHospital(a); this.ensureAddresses(); return r; }
      case 'NOTIF_CLEAR': s.notifLog = (s.notifLog || []).filter((n) => n.id !== a.id); return { ok: true };
      case 'NOTIF_CLEAR_ALL': s.notifLog = []; return { ok: true };
      case 'SHOP_BUY_BUILDING': { const r = this.shopBuyBuilding(a); this.ensureAddresses(); return r; }
      case 'SHOP_BUY_VEHICLE': return this.shopBuyVehicle(a);
      case 'SHOP_UPGRADE_BUILDING': return this.shopUpgradeBuilding(a);
      case 'SHOP_BUY_HOSPITAL': { const r = this.shopBuyHospital(a); this.ensureAddresses(); return r; }
      case 'SHOP_BUY_DEPT': return this.shopBuyDept(a);
      case 'RENAME': return this.rename(a);
      case 'RESOURCE_REBASE': {   // change which building a vehicle is based at (does not send it anywhere)
        const r = s.resources.find((x) => x.callsign === a.callsign); if (!r) return { ok: false, error: 'Unknown vehicle.' };
        const st = s.stations.find((x) => x.id === a.stationId); if (!st) return { ok: false, error: 'Building not found.' };
        if (st.id === r.stationId) return { ok: false, error: `${r.callsign} is already based at ${st.name}.` };
        const v = (require('../../src/shared/catalog.json').vehicles || []).find((x) => x.code === r.type);
        if (v && v.at && !v.at.includes(st.code)) return { ok: false, error: `${v.name} cannot be based at this type of building.` };
        if (this.buildingUsed(st) >= this.buildingSpaces(st)) return { ok: false, error: `${st.name} has no free parking spaces.` };
        const from = r.station; r.stationId = st.id; r.station = st.name; r.postId = null;
        for (const x of s.stations) if (x.vehicleOrder) x.vehicleOrder = x.vehicleOrder.filter((c) => c !== r.callsign);
        this.log('info', `${r.callsign} is now based at ${st.name} (was ${from}). It has not been sent there.`);
        return { ok: true };
      }
      case 'STATION_VEHICLE_ORDER': {   // the player's own order for the vehicles based at a station
        const st = this.s.stations.find((x) => x.id === a.stationId); if (!st) return { ok: false, error: 'Building not found.' };
        const here = new Set(this.s.resources.filter((r) => r.stationId === st.id).map((r) => r.callsign));
        st.vehicleOrder = (Array.isArray(a.order) ? a.order : []).filter((c, i, arr) => here.has(c) && arr.indexOf(c) === i);
        return { ok: true };
      }
      case 'CUSTODY_CONFIRM': return this.custodyConfirm(a.incidentId, a.suiteId);
      case 'CUSTODY_RELEASE': return this.custodyRelease(a.incidentId);
      case 'TRANSPORT_DISCHARGE': return this.transportDischarge(a.incidentId);
      case 'TRANSPORT_CONFIRM': return this.transportConfirm(a.incidentId, a.hospitalId, !!a.prealert);
      case 'POLICE_SPAWN': { if (!this.policeOwned()) return { ok: false, error: 'Build a police station that takes calls first.' }; const inc = await this.spawnPoliceIncident(a.typeId || null); return inc ? { ok: true, incidentId: inc.id } : { ok: false, error: 'No police incident could be created right now.' }; }
      case 'FIRE_SPAWN': { if (!this.fireOwned()) return { ok: false, error: 'Build a fire station that takes calls first.' }; const inc = await this.spawnFireIncident(a.typeId || null); return inc ? { ok: true, incidentId: inc.id } : { ok: false, error: 'No fire incident could be created right now.' }; }
      case 'ALLOCATE': return this.allocate(a.incidentId, a.callsigns);
      case 'STAND_DOWN': return this.standDown(a.callsign, a.reason);
      case 'INCIDENT_CATEGORY': return this.setCategory(a.incidentId, a.delta);
      case 'INCIDENT_CLOSE': return this.closeIncident(a.incidentId, a.reason);
      case 'MAP_FOCUS': { s.ui = { ...(s.ui || {}), mapFocus: { id: a.id, lat: a.lat, lng: a.lng, at: Date.now() } }; return { ok: true }; }
      case 'INCIDENT_CANCEL': return this.cancelIncident(a.incidentId);
      case 'NOTIF_TEST': { const e = NEV.find((x) => x.key === a.kind); if (!e) return { ok: false }; this.alert(e.key, { ...e.sample, silent: true }); return { ok: true }; }
      case 'PINNED_ACK': { const p = (s.pinned || []).find((x) => x.id === a.id); if (!p) return { ok: false }; if (['sceneUnsafe', 'criticalIncident'].includes(p.kind)) s.pinned = s.pinned.filter((x) => x.id !== a.id); else p.acked = true; return { ok: true }; }
      case 'TOAST_DISMISS': s.toasts = (s.toasts || []).filter((t) => t.id !== a.id); return { ok: true };
      case 'BANNER_DISMISS': s.banners = s.banners.filter((b) => b.id !== a.id); return { ok: true };
      case 'RESOURCE_SHIFT': return this.shiftAction(a.callsign, a.mode, a.minutes);
      case 'RESOURCE_STATUS': return this.setStatus(a.callsign, a.to, a.stationId || null, a.reason || '');
      case 'RESOURCE_ACK_EMERGENCY': { const r = s.resources.find((x) => x.callsign === a.callsign); if (r) { r.emergencyAck = true; this.log('info', `Crew emergency for ${r.callsign} acknowledged.`); } return { ok: !!r }; }
      case 'OPERATOR_SET': {
        const o = s.operator;
        if (o.accountId && (a.name !== undefined || a.username !== undefined || a.reset)) return { ok: false, error: 'Your display name and username belong to your account. Change them in Account settings.' };
        if (a.name !== undefined) { const n = String(a.name || '').trim().slice(0, 40); if (!n) return { ok: false, error: 'Enter a name.' }; o.name = n; }
        if (a.username !== undefined) { const u = String(a.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24); if (u.length < 3) return { ok: false, error: 'A username needs at least 3 letters or numbers.' }; o.username = u; }
        if (a.avatar !== undefined) { if (a.avatar && (typeof a.avatar !== 'string' || !a.avatar.startsWith('data:image/') || a.avatar.length > 200000)) return { ok: false, error: 'That image is too large. Pick one under about 150 KB.' }; o.avatar = a.avatar || ''; }
        if (a.role !== undefined) { const ROLES = ['Call Taker', 'Dispatcher', 'Call Taker and Dispatcher']; if (!ROLES.includes(a.role)) return { ok: false, error: 'Choose a valid role.' }; o.role = a.role; }
        if (a.experience !== undefined) { if (!['new', 'some', 'experienced'].includes(a.experience)) return { ok: false, error: 'Choose a valid experience level.' }; o.experience = a.experience; }
        if (a.reset) { o.name = 'Operator ' + o.id; o.username = 'operator' + o.id; o.avatar = ''; }
        return { ok: true };
      }
      case 'SIGN_ON': {
        const o = s.operator, ROLES = ['Call Taker', 'Dispatcher', 'Call Taker and Dispatcher'];
        if (a.role && ROLES.includes(a.role)) o.role = a.role;
        const desk = Math.max(1, Math.min(24, Math.floor(Number(a.desk) || 1)));
        o.shift = { signedOnAt: Date.now(), desk, role: o.role, shiftsSigned: ((o.shift && o.shift.shiftsSigned) || 0) + 1, base: { ...s.stats } };
        return { ok: true, shift: o.shift };
      }
      case 'SIGN_OFF': { if (s.operator.shift) s.operator.shift.signedOffAt = Date.now(); s.operator.shift = null; return { ok: true }; }
      case 'ONBOARDING_DONE': { s.operator.onboarded = { at: Date.now(), skipped: !!a.skipped }; return { ok: true }; }
      case 'RESOURCE_TO_POST': return this.setStatus(a.callsign, 'TO POST', a.stationId || null);
      case 'REGION_NEW_GAME': {
        const w = this.getWorld();
        const keep = { settings: s.settings, rules: s.rules, credits: s.credits, speed: s.clock.speed, mode: s.calls.mode };
        const md = s.mapData;
        this.s = newGameState({ region: a.region, world: w, keep }); this.s.mapData = md;
        this.routes.clear(); this.refreshHospitals(); this.sspInit(); this.applyCatalogue(); this.bootstrap();
        return { ok: true };
      }
      case 'SAVE_RESET': { const md = s.mapData, keep = require('./usersettings').split(s.settings).personal; this.s = migrate(createInitialState(), { keepSettings: keep }); this.s.mapData = md; this.routes.clear(); this.refreshHospitals(); this.sspInit(); this.applyCatalogue(); this.bootstrap(); return { ok: true }; }
      default: return { ok: false, error: 'Unknown action' };
    }
  }
}

ECON.install(Engine);
require('./autocall').install(Engine);
require('./autoalloc').install(Engine);
require('./services').install(Engine);
require('./fire').install(Engine);
require('./firecall').install(Engine);
require('./police').install(Engine);
require('./links').install(Engine);
require('./custody').install(Engine);
require('./ssp').install(Engine); require('./catalogue').install(Engine);
module.exports = { Engine };
