'use strict';
// Police incidents: generation, grades, attendance and clearing. Police incident types live in their own file
// (src/shared/police-incidents.json). They follow the Fire approach: attendance slots, essential vehicles, full-attendance bonus.
// Until the player builds a police station that takes calls, nothing here ever runs and the game plays as it always has.
const POL = require('../../src/shared/police-incidents.json');
const NAMES = require('./names');
const { hav } = require('../geo/geo');
const MIN = 60000;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const TYPES = POL.types, BYID = Object.fromEntries(TYPES.map((t) => [t.id, t]));
const GR = POL.grades;
/** Grades a dispatcher can move an incident between by hand. The others are fixed by what kind of job they are. */
const MOVABLE = ['emergency', 'priority', 'r24'];

const methods = {
  policeType(id) { return BYID[id] || null; },
  policeStats() { return this.svcStats('police'); },
  policeOwned() { return this.stationsOfService('police', { callers: true }).length > 0; },
  /** The response target for one incident, in seconds. A Scheduled Appointment's target is the end of its booked slot. */
  incTarget(inc) { return inc.targetSec != null ? inc.targetSec : this.s.rules.targets[inc.category]; },

  policeAllowedTypes() { return TYPES.filter((t) => this.groupAllowed(t)); },
  pickPoliceType() {
    const list = this.policeAllowedTypes().filter((t) => !t.linkOnly); if (!list.length) return null;
    let r = Math.random() * list.reduce((a, t) => a + t.weight, 0);
    for (const t of list) { r -= t.weight; if (r <= 0) return t; }
    return list[0];
  },
  async spawnPoliceIncident(typeId = null) {
    const t = typeId ? BYID[typeId] : this.pickPoliceType();
    if (!t || !this.policeOwned()) return null;
    if ((this._polPending || 0) >= 2) return null;
    this._polPending = (this._polPending || 0) + 1;
    try {
      const addr = await this.addressNow({ group: t.id });
      return this.createPoliceIncident(t, addr);
    } finally { this._polPending--; }
  },
  createPoliceIncident(t, addr, opts = {}) {
    const s = this.s, d = new Date(s.clock.sim), gk = opts.grade || t.grade, g = GR[gk], year = d.getFullYear();
    const code = `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${year}`;
    const caller = opts.callerName || NAMES.person(Math.random() < 0.5 ? 'm' : 'f', Math.round(rnd(22, 70)), year, null).name;
    const flags = []; if (!opts.fromCall) for (const [h, p] of t.flags || []) if (Math.random() < p) flags.push(h);
    const attend = t.attend.map((x) => ({ ...x }));
    const label = t.labels ? pick(t.labels) : t.label;
    const inc = {
      id: `${code}(${String(s.seq.incident++).padStart(4, '0')})`, service: 'police', services: ['POLICE'], category: g.cat, grade: gk, typeId: t.id,
      location: addr.text, lat: addr.lat, lng: addr.lng, status: 'UNALLOCATED', createdAt: s.clock.sim, complaint: label, patient: null,
      callerNumber: opts.callerNumber || '07' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'),
      firstArrivalAt: 0, responseSec: 0, targetMet: null, outcome: null, conveyingBy: null, hospital: null, closedAt: 0,
      callTaker: s.operator?.id ? `Operator ${s.operator.id}` : 'Operator', timeline: [], callAt: s.clock.sim, detAt: 0, cbAt: 0,
      attend, required: attend.reduce((a, x) => a + x.n, 0), workMin: Math.round(rnd(t.workMin[0], t.workMin[1])), workDone: 0, mustHave: t.mustHave || null,
      details: { callType: label, description: t.description, callerName: caller, callerType: 'Member of the public', flags, hazards: flags.join(', '), when: 'Just now', autoTaken: !opts.fromCall },
    };
    if (gk === 'appt') {   // a booked visit: the target is the end of the slot
      const [lo, hi] = POL.economy.apptLeadHours, lead = rnd(lo, hi) * 60 * MIN, len = POL.economy.apptSlotHours * 60 * MIN;
      inc.slotStart = s.clock.sim + lead; inc.slotEnd = inc.slotStart + len; inc.targetSec = Math.round((inc.slotEnd - s.clock.sim) / 1000);
    }
    // Timed grades stay out of Unallocated and Demand until they are nearly due: Response24 from 2 hours before its deadline, appointments from 30 minutes before the slot.
    if (gk === 'appt') inc.dueAt = inc.slotStart - POL.economy.apptDueMin * MIN;
    else if (g.cat === 23) inc.dueAt = inc.createdAt + this.incTarget(inc) * 1000 - POL.economy.r24DueHours * 60 * MIN;
    if (inc.dueAt && s.clock.sim < inc.dueAt) inc.pending = true; else delete inc.dueAt;
    const dup = opts.linkedTo ? null : s.incidents.find((o) => o.status !== 'CLEARED' && o.service === 'police' && hav(o.lat, o.lng, inc.lat, inc.lng) < 120 && s.clock.sim - o.createdAt < 60 * MIN);
    this.tl(inc, `Incident ${inc.id} created as ${g.name} (${label})`);
    s.incidents.push(inc);
    if (dup) { this.tl(inc, `Possible duplicate of ${dup.id}`); this.tl(dup, `Possible duplicate: ${inc.id}`); inc.details.duplicateOf = dup.id; }
    if (!opts.linkedTo) { this.earn(s.rules.creditsPerCall); s.stats.callsHandled++; }   // a linked incident came in on the same call
    this.log('info', `Incident ${inc.id} created: Police, ${g.name}, ${label}, ${addr.text}.`);
    if (gk === 'cr') {   // the call taker resolves it. No vehicle is sent, so it closes straight away.
      inc.required = 0; inc.status = 'CLEARED'; inc.closedAt = s.clock.sim; inc.outcome = 'resolved'; inc.targetMet = null;
      this.tl(inc, 'Resolved by the call taker. No police response required'); this.tl(inc, 'Incident closed: Contact Resolution');
      return inc;
    }
    if (!inc.pending) this.alert('call', { title: 'NEW POLICE CALL', incidentId: inc.id });
    if (!opts.linkedTo && !opts.noLink) this.makeLinks(inc, t);
    return inc;
  },
  /** Extra police calls alongside the others, only once the player owns a police station that takes calls. (Auto Call Taking only for now.) */
  generatePoliceCalls(dtSimSec) {
    if (!this.policeOwned()) return;
    let lambda = this.rate() * dtSimSec / 3600 * POL.economy.callRate;
    while (lambda > 0) { if (Math.random() < Math.min(1, lambda)) this.spawnPoliceIncident().catch(() => {}); lambda -= 1; }
  },
  /** First vehicle on scene: response target, credits, and the on-scene work starts. (Shared by Fire and Police.) */
  /** A police crew has finished: it goes to Clear where it is. */
  policeFinishScene(res, inc) {
    const sim = this.s.clock.sim, need = inc.workMin * (this.s.rules.timeScale || 1), m = this.fireMatch(inc);
    if (inc.workDone < need || m.missingEssential.length) { res.dwellUntil = sim + 3000; return; }
    if (inc.arrest) { this.policeCustodyStep(res, inc); return; }
    this.clearInPlace(res, inc);
  },
  /** Raise or lower a police incident's grade by hand. Only Emergency, Priority and Response24 can be moved. */
  policeSetGrade(inc, delta) {
    const i = MOVABLE.indexOf(inc.grade);
    if (i < 0) return { ok: false, error: `A ${GR[inc.grade].name} incident's grade cannot be changed by hand.` };
    const n = Math.max(0, Math.min(MOVABLE.length - 1, i + (delta > 0 ? 1 : -1)));
    if (n === i) return { ok: false, error: n === 0 ? 'Already Emergency.' : 'Already Response24.' };
    this.policeChangeGrade(inc, MOVABLE[n]);
    return { ok: true, category: GR[MOVABLE[n]].name };
  },
  policeChangeGrade(inc, grade, why = 'by the dispatcher') {
    const g = GR[grade]; inc.grade = grade; inc.category = g.cat;
    this.tl(inc, `Grade changed to ${g.name} ${why}`); this.log('info', `Incident ${inc.id} is now ${g.name}.`);
    // Moving into or out of Response24 changes when the job counts as unallocated.
    if (grade === 'r24' || g.cat === 23) { inc.dueAt = inc.createdAt + this.incTarget(inc) * 1000 - POL.economy.r24DueHours * 60 * MIN; if (this.s.clock.sim >= inc.dueAt) { delete inc.dueAt; inc.pending = false; } }
    else { delete inc.dueAt; inc.pending = false; }
    if (!inc.firstArrivalAt) { inc.targetWarned = false; inc.riskWarned = false; inc.escalated = false; }
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install, POL, TYPES };
