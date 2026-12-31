'use strict';
// Fire incidents: generation, attendance, on-scene work and clearing. Fire incident types live in their own file
// (src/shared/fire-incidents.json). They are not part of the ECAS triage bank, so no fire call can reach ECAS until fire call taking is built.
const FIRE = require('../../src/shared/fire-incidents.json');
const CAT = require('../../src/shared/catalog.json');
const NAMES = require('./names');
const { hav } = require('../geo/geo');
const SV = require('./services');
const MIN = 60000;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const TYPES = FIRE.types, BYID = Object.fromEntries(TYPES.map((t) => [t.id, t]));
const GR = FIRE.grades, GRADE_OF_CAT = Object.fromEntries(Object.entries(GR).map(([k, v]) => [v.cat, k]));
const capsOf = (code) => ((CAT.vehicles.find((v) => v.code === code) || {}).caps) || [];
const countsOf = (code) => ((CAT.vehicles.find((v) => v.code === code) || {}).counts) || [];
const ASSIGNED = new Set(['ALLOCATED', 'MOBILE', 'AT SCENE']);

const methods = {
  fireType(id) { return BYID[id] || null; },
  /** A triage group or a fire incident type, by id. */
  groupSpec(id) { return require('./triage').group(id) || BYID[id] || (this.policeType ? this.policeType(id) : null) || null; },
  /** Response figures kept per service (fire, police), so the ambulance ones stay exactly as they were. */
  svcStats(sv) { return (this.s.stats[sv] ||= { targetsMet: 0, targetsMissed: 0, respTotal: 0, respCount: 0 }); },
  fireStats() { return this.svcStats('fire'); },
  fireOwned() { return this.stationsOfService('fire', { callers: true }).length > 0; },

  /** Which vehicles fill which parts of the full attendance. `pool` is the list of vehicles to count. Specific types first, then pumps. */
  fillSlots(inc, pool) {
    const left = pool.slice(), out = (inc.attend || []).map((s) => ({ ...s, have: 0 }));
    const take = (s, test) => { for (let i = left.length - 1; i >= 0 && s.have < s.n; i--) if (test(left[i])) { left.splice(i, 1); s.have++; } };
    for (const s of out) if (s.type) take(s, (r) => r.type === s.type);
    for (const s of out) if (s.cap) take(s, (r) => capsOf(r.type).includes(s.cap));
    // A vehicle that can count as another type (an Armed Traffic Car as a Traffic Car or an ARV) fills one slot only, as it leaves the pool once used.
    for (const s of out) if (s.type) take(s, (r) => countsOf(r.type).includes(s.type));
    return out;
  },
  /** Attendance now: what has been sent, what has arrived, what is still missing and which missing vehicles are essential. */
  fireMatch(inc) {
    const rs = this.s.resources.filter((r) => r.incidentId === inc.id && ASSIGNED.has(r.status));
    const sent = this.fillSlots(inc, rs), here = this.fillSlots(inc, rs.filter((r) => r.status === 'AT SCENE'));
    const need = (inc.attend || []).reduce((a, s) => a + s.n, 0) || 1;
    const sum = (l) => l.reduce((a, s) => a + Math.min(s.have, s.n), 0);
    const state = sent.map((s, i) => ({ key: s.key, label: s.label, n: s.n, essential: !!s.essential, sent: s.have, here: here[i].have }));
    const missingEssential = state.filter((s) => s.essential && s.here < s.n).map((s) => s.label);
    // A required vehicle type only has to have been on scene once. It may leave before the rest of the attendance arrives.
    if (inc.mustHave) { if (rs.some((r) => r.status === 'AT SCENE' && inc.mustHave.anyOf.includes(r.type))) inc.mustSeen = true; if (!inc.mustSeen) missingEssential.push(inc.mustHave.label); }
    return { state, fulfilSent: sum(sent) / need, fulfilHere: sum(here) / need, fullHere: sum(here) >= need, missingEssential };
  },

  /** Fire incident types the player's buildings could attend right now. */
  fireAllowedTypes() { return TYPES.filter((t) => this.groupAllowed(t)); },
  pickFireType() {
    const list = this.fireAllowedTypes(); if (!list.length) return null;
    let r = Math.random() * list.reduce((a, t) => a + t.weight, 0);
    for (const t of list) { r -= t.weight; if (r <= 0) return t; }
    return list[0];
  },
  /** One new fire incident, placed where the player's fire stations cover. */
  async spawnFireIncident(typeId = null) {
    const t = typeId ? BYID[typeId] : this.pickFireType();
    if (!t || !this.fireOwned()) return null;
    if ((this._firePending || 0) >= 2) return null;
    this._firePending = (this._firePending || 0) + 1;
    try {
      const addr = await this.addressNow({ group: t.id });
      return this.createFireIncident(t, addr);
    } finally { this._firePending--; }
  },
  createFireIncident(t, addr, opts = {}) {
    const s = this.s, d = new Date(s.clock.sim), g = GR[opts.grade || t.grade], year = d.getFullYear();
    const code = `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${year}`;
    const caller = opts.callerName || NAMES.person(Math.random() < 0.5 ? 'm' : 'f', Math.round(rnd(22, 70)), year, null).name;
    const flags = []; if (t.persons) flags.push('Persons Reported');
    if (!opts.fromCall) for (const [h, p] of t.hazards || []) if (Math.random() < p) flags.push(h);   // a call-taker finds hazards by asking
    const attend = t.attend.map((x) => ({ ...x }));
    const inc = {
      id: `${code}(${String(s.seq.incident++).padStart(4, '0')})`, service: 'fire', services: ['FIRE'], category: GR[opts.grade || t.grade].cat, grade: opts.grade || t.grade, typeId: t.id,
      location: addr.text, lat: addr.lat, lng: addr.lng, status: 'UNALLOCATED', createdAt: s.clock.sim, complaint: t.label, patient: null,
      callerNumber: opts.callerNumber || '07' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'),
      firstArrivalAt: 0, responseSec: 0, targetMet: null, outcome: null, conveyingBy: null, hospital: null, closedAt: 0,
      callTaker: s.operator?.id ? `Operator ${s.operator.id}` : 'Operator', timeline: [], callAt: s.clock.sim, detAt: 0, cbAt: 0,
      personsReported: !!t.persons, attend, required: attend.reduce((a, x) => a + x.n, 0), workMin: Math.round(rnd(t.workMin[0], t.workMin[1])), workDone: 0,
      details: { callType: t.label, description: t.description, callerName: caller, callerType: 'Member of the public', flags, hazards: flags.filter((f) => f !== 'Persons Reported').join(', '), when: 'Just now', autoTaken: !opts.fromCall },
    };
    const dup = s.incidents.find((o) => o.status !== 'CLEARED' && o.service === 'fire' && hav(o.lat, o.lng, inc.lat, inc.lng) < 120 && s.clock.sim - o.createdAt < 60 * MIN);
    this.tl(inc, `Incident ${inc.id} created as ${g.name} (${t.label})`);
    s.incidents.push(inc);
    if (dup) { this.tl(inc, `Possible duplicate of ${dup.id}`); this.tl(dup, `Possible duplicate: ${inc.id}`); inc.details.duplicateOf = dup.id; }
    this.earn(s.rules.creditsPerCall); s.stats.callsHandled++;
    this.log('info', `Incident ${inc.id} created: Fire, ${g.name}, ${t.label}, ${addr.text}.`);
    this.alert('call', { title: 'NEW FIRE CALL', incidentId: inc.id });
    if (t.link && !opts.noLink) this.createLinkedAmbulance(inc, t);
    return inc;
  },
  /** A fire job with people hurt or trapped also creates an ambulance incident at the same address. Each has its own stack,
   *  target and credits. The two are marked as linked. Needs an ambulance station that covers the area. */
  createLinkedAmbulance(fireInc, t, link = null) {
    const L = link || t.link, hasAmb = this.s.stations.some((x) => (x.service || 'ambulance') === 'ambulance');
    if (!hasAmb) { this.tl(fireInc, 'No ambulance cover, so no linked ambulance incident was created'); return null; }
    const amb = this.createIncident({
      category: L.category, addr: { lat: fireInc.lat, lng: fireInc.lng, text: fireInc.location }, complaint: L.complaint,
      patient: { name: 'Unknown', age: 0 }, callerNumber: fireInc.callerNumber, linkedTo: fireInc.id,
      details: { callType: L.complaint, nocCode: '', nocDesc: '', flags: ['Linked to Fire'], callerName: fireInc.details.callerName, callerType: 'Passed on by the Fire Service',
        dob: '', patients: L.people, people: L.people, ageGroup: 'Adult', hazards: fireInc.details.hazards || '', when: 'Just now', description: `Linked to fire incident ${fireInc.id}.`, autoTaken: true },
    });
    amb.required = L.required; amb.need = amb.need || null; amb.callAt = fireInc.callAt;
    fireInc.linkedId = amb.id;
    this.tl(amb, `Linked to fire incident ${fireInc.id}`); this.tl(fireInc, `Linked ambulance incident ${amb.id} created`);
    this.log('info', `Incident ${amb.id} is linked to fire incident ${fireInc.id}.`);
    return amb;
  },
  /** Tell the partner when one half of a linked pair closes. */
  noteLinkedClosures() {
    for (const i of this.s.incidents) {
      if (!i.linkedId || i.status !== 'CLEARED' || i.linkNoted) continue;
      i.linkNoted = true; const o = this.s.incidents.find((x) => x.id === i.linkedId);
      if (o && o.status !== 'CLEARED') this.tl(o, `Linked incident ${i.id} has closed`);
    }
  },
  /** Extra fire calls alongside the ambulance ones, only once the player owns a fire station that takes calls. */
  generateFireCalls(dtSimSec) {
    if (!this.fireOwned()) return;
    let lambda = this.rate() * dtSimSec / 3600 * 0.35;
    while (lambda > 0) { if (Math.random() < Math.min(1, lambda)) this.spawnFireIncident().catch(() => {}); lambda -= 1; }
  },

  /** On-call crews take a couple of extra minutes to turn out. */
  onCallDelayMs(res) {
    const st = this.s.stations.find((x) => x.id === (res.postId || res.stationId)) || this.s.stations.find((x) => x.id === res.stationId);
    return st && st.code === 'ON-CALL FS' ? rnd(...FIRE.economy.onCallExtraSec) * 1000 : 0;
  },

  /** First vehicle on scene at a fire incident: response target, credits, and the on-scene work starts. */
  fireArrive(res, inc) {
    const sim = this.s.clock.sim, R = this.s.rules;
    res.status = 'AT SCENE'; res.dest = null; res.dwellUntil = sim + MIN;
    this.tl(inc, `Resource ${res.callsign} arrived at scene`);
    if (!inc.firstArrivalAt) {
      inc.firstArrivalAt = sim; inc.responseSec = Math.round((sim - inc.createdAt) / 1000); inc.lastWork = sim;
      if (inc.service === 'police' && !inc.arrestRolled) this.policeRollArrest(inc);   // does this job end in an arrest?
      const fs = this.svcStats(inc.service); fs.respTotal += inc.responseSec; fs.respCount++;   // fire keeps its own response figures, so the ambulance ones stay as they were
      inc.targetMet = inc.responseSec <= this.incTarget(inc);
      const mm = Math.floor(inc.responseSec / 60), ss = String(inc.responseSec % 60).padStart(2, '0');
      if (inc.targetMet) { const b = R.creditsPerTarget[inc.category] || 0; this.earn(b); this.svcStats(inc.service).targetsMet++; const t = `${res.callsign} on scene at ${inc.id} in ${mm}:${ss}. Target met, +${b} credits.`; this.log('good', t); this.alert('targetMet', { text: t, incidentId: inc.id }); }
      else { this.svcStats(inc.service).targetsMissed++; const t = `${res.callsign} on scene at ${inc.id} in ${mm}:${ss}. Target missed.`; this.log('bad', t); this.alert('onScene', { text: t, incidentId: inc.id }); }
    }
  },
  /** Each second: work on scene goes faster the nearer the attendance is to full, and finishes only once essential vehicles have arrived. */
  tickFire(sim) {
    this.noteLinkedClosures();
    const ts = this.s.rules.timeScale || 1;
    for (const inc of this.s.incidents) {
      if ((inc.service !== 'fire' && inc.service !== 'police') || inc.status === 'CLEARED') continue;
      const m = this.fireMatch(inc);
      inc.attendNow = m.state; inc.attendFull = m.fullHere; inc.missingEssential = m.missingEssential;
      if (!inc.firstArrivalAt) continue;
      const scene = this.s.resources.filter((r) => r.incidentId === inc.id && r.status === 'AT SCENE');
      const dt = Math.max(0, Math.min(5 * MIN, sim - (inc.lastWork || sim))) / MIN; inc.lastWork = sim;
      if (!scene.length) continue;
      const rate = 0.4 + 0.6 * m.fulfilHere, need = inc.workMin * ts;
      inc.workDone += dt * rate;
      if (m.fullHere && !inc.bonusPaid && !(inc.service === 'police' && inc.required < 2)) { inc.bonusPaid = true; const b = (inc.service === 'police' ? require('../../src/shared/police-incidents.json') : FIRE).economy.fullAttendanceBonus; this.earn(b); this.tl(inc, 'Full attendance on scene'); this.log('good', `Full attendance at ${inc.id}. +${b} credits.`); }
      this.dropFlag(inc, 'Awaiting Essential Vehicle');
      const done = inc.workDone >= need;
      if (done && m.missingEssential.length) { this.addFlag(inc, 'Awaiting Essential Vehicle'); if (!inc.essentialNoted) { inc.essentialNoted = true; this.tl(inc, `Work is complete but the incident cannot close until it has: ${m.missingEssential.join(', ')}`); } }
      const end = done && !m.missingEssential.length ? sim : sim + Math.max(2000, ((need - inc.workDone) / rate) * MIN);
      if (!(inc.arrest && inc.custodyState)) for (const r of scene) r.dwellUntil = end;   // once there is an arrest, the custody steps set the timing
    }
  },
  /** A fire crew has finished: it goes to Clear where it is. There is nothing to decide about hospitals. */
  fireFinishScene(res, inc) {
    const sim = this.s.clock.sim, need = inc.workMin * (this.s.rules.timeScale || 1);
    const m = this.fireMatch(inc);
    if (inc.workDone < need || m.missingEssential.length) { res.dwellUntil = sim + 3000; return; }
    this.clearInPlace(res, inc);
  },
  /** Whether a vehicle would fill a part of the attendance that is still empty. Any vehicle can be sent; this only says which are wanted. */
  fireFits(inc, r) {
    const rs = this.s.resources.filter((x) => x.incidentId === inc.id && ASSIGNED.has(x.status));
    const before = this.fillSlots(inc, rs).reduce((a, s) => a + Math.min(s.have, s.n), 0), after = this.fillSlots(inc, [...rs, r]).reduce((a, s) => a + Math.min(s.have, s.n), 0);
    return after > before;
  },
  /** Raise or lower a fire incident's grade by hand: Emergency, Prompt, Non-Emergency. */
  fireSetGrade(inc, delta) {
    const order = ['emergency', 'prompt', 'non'], i = order.indexOf(inc.grade), n = Math.max(0, Math.min(2, i + (delta > 0 ? 1 : -1)));
    if (n === i) return { ok: false, error: n === 0 ? 'Already Emergency.' : 'Already Non-Emergency.' };
    this.fireChangeGrade(inc, order[n]);
    return { ok: true, category: GR[order[n]].name };
  },
  fireChangeGrade(inc, grade, why = 'by the dispatcher') {
    const g = GR[grade]; inc.grade = grade; inc.category = g.cat;
    this.tl(inc, `Grade changed to ${g.name} ${why}`); this.log('info', `Incident ${inc.id} is now ${g.name}.`);
    if (!inc.firstArrivalAt) { inc.targetWarned = false; inc.riskWarned = false; }
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install, FIRE, TYPES, GRADE_OF_CAT };
