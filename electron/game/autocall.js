// Auto Call Taking: calls arrive already taken and triaged. They become incidents on the unallocated stack, so the
// player only allocates and dispatches. The triage is done the correct way (every question asked, escalations found).
const TRI = require('./triage');
const rnd = (a, b) => a + Math.random() * (b - a);

const DEF_PEAKS = [{ from: 17, to: 22, mult: 1.6 }];
const DEF_QUIET = { every: [30, 90], len: [10, 25], mult: 0.3 };
const DEF_SURGE = { every: [40, 90], len: [5, 12], mult: 3 };
const MIN = 60000;
const range = (r, d) => (Array.isArray(r) && r.length === 2 && r[0] > 0 && r[1] >= r[0] ? r : d);

const methods = {
  /** Calls per hour right now, from the volume setting, peak periods, quiet spells and surges. Also records the current phase. */
  rate() {
    const cg = this.s.calls, sim = this.s.clock.sim, m = cg.mods, A = cg.auto;
    let rate = A.callsPerHour, phase = 'Normal';
    if (A.eveningPeaks) {
      const d = new Date(sim), h = d.getHours() + d.getMinutes() / 60;
      const pk = (Array.isArray(A.peaks) ? A.peaks : DEF_PEAKS).find((p) => (p.from <= p.to ? h >= p.from && h < p.to : h >= p.from || h < p.to));
      if (pk) { rate *= pk.mult; phase = 'Peak period'; }
    }
    const Q = { ...DEF_QUIET, ...(A.quiet || {}) }, S = { ...DEF_SURGE, ...(A.surge || {}) };
    const qEvery = range(Q.every, DEF_QUIET.every), qLen = range(Q.len, DEF_QUIET.len), sEvery = range(S.every, DEF_SURGE.every), sLen = range(S.len, DEF_SURGE.len);
    if (A.quietSpells || m.manualQuiet) {
      if (A.quietSpells) {
        if (!m.nextQuietAt) m.nextQuietAt = sim + rnd(...qEvery) * MIN;
        if (!m.quietUntil && sim >= m.nextQuietAt) { m.quietUntil = sim + rnd(...qLen) * MIN; m.nextQuietAt = m.quietUntil + rnd(...qEvery) * MIN; }
      }
      if (m.quietUntil && sim >= m.quietUntil) { m.quietUntil = 0; m.manualQuiet = false; }
      if (m.quietUntil) { rate *= Q.mult; phase = 'Quiet spell'; }
    } else m.quietUntil = 0;
    if (A.surges || m.manualSurge) {
      if (A.surges) {
        if (!m.nextSurgeAt) m.nextSurgeAt = sim + rnd(...sEvery) * MIN;
        if (!m.surgeUntil && sim >= m.nextSurgeAt) { m.surgeUntil = sim + rnd(...sLen) * MIN; m.nextSurgeAt = m.surgeUntil + rnd(...sEvery) * MIN; this.log('bad', 'Demand surge: call volume is rising.'); }
      }
      if (m.surgeUntil && sim >= m.surgeUntil) { m.surgeUntil = 0; m.manualSurge = false; }
      if (m.surgeUntil) { rate *= S.mult; phase = 'Surge'; }
    } else m.surgeUntil = 0;
    m.phase = phase; m.rateNow = Math.round(rate * 10) / 10;
    return rate;
  },

  /** Start or end a quiet spell or surge by hand. */
  callEvent(kind) {
    const cg = this.s.calls, m = cg.mods, sim = this.s.clock.sim, A = cg.auto;
    const Q = { ...DEF_QUIET, ...(A.quiet || {}) }, S = { ...DEF_SURGE, ...(A.surge || {}) };
    if (kind === 'surge') { m.manualSurge = true; m.quietUntil = 0; m.manualQuiet = false; m.surgeUntil = sim + rnd(...range(S.len, DEF_SURGE.len)) * MIN; this.log('bad', 'Demand surge: call volume is rising.'); }
    else if (kind === 'quiet') { m.manualQuiet = true; m.surgeUntil = 0; m.manualSurge = false; m.quietUntil = sim + rnd(...range(Q.len, DEF_QUIET.len)) * MIN; this.log('info', 'A quiet spell has started.'); }
    else if (kind === 'end') { m.surgeUntil = 0; m.quietUntil = 0; m.manualSurge = false; m.manualQuiet = false; }
    else return { ok: false, error: 'Unknown event.' };
    return { ok: true };
  },

  /** One fully triaged call, straight to an incident. */
  async spawnAutoIncident() {
    const s = this.s, cg = s.calls;
    if ((this._autoPending || 0) >= 3) return null;
    this._autoPending = (this._autoPending || 0) + 1;
    try {
      const pretruth = TRI.newTruth(s.clock.sim);
      const addr = await this.addressNow(pretruth);
      const d = new Date(s.clock.sim), code = `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${d.getFullYear()}`;
      const c = { id: `CALL/${code}/${String(cg.seq++).padStart(4, '0')}`, number: '07' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'), createdAt: Date.now(), answeredAt: Date.now(), answeredSim: s.clock.sim, pre: addr, state: 'auto' };
      c.truth = pretruth;
      c.transcript = [{ who: 'caller', text: TRI.openingLine(c.truth) }];
      c.t = { rec: {}, asked: {}, said: {}, bridged: true, advised: true };
      c.t.rec.breathing = c.truth.breathing === 'none' ? 'no' : 'yes';
      c.t.rec.conscious = c.truth.conscious === 'unconscious' ? 'no' : 'yes';
      const g = TRI.group(c.truth.group);
      const keys = Object.keys(TRI.BANK.core).filter((k) => k !== 'bridge' && k !== 'advice');
      for (const k of keys) await this.askQ(c, k);
      if (g) for (const q of g.questions || []) await this.askQ(c, `${g.id}.${q.id}`);
      c.disposition = TRI.dispose(c);
      const inc = this.incidentFromCall(c, addr, { name: c.truth.patient.name, dob: c.truth.patient.dob, address: addr.text, happened: c.t.said.happened });
      inc.details = { ...(inc.details || {}), autoTaken: true };
      this.callEnded(c, 'Incident created (auto call taking)', inc.id);
      return inc;
    } finally { this._autoPending--; }
  },

  generateAutoCalls(dtSimSec) {
    let lambda = this.rate() * dtSimSec / 3600;
    while (lambda > 0) { if (Math.random() < Math.min(1, lambda)) this.spawnAutoIncident().catch(() => {}); lambda -= 1; }
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install, DEF_PEAKS, DEF_QUIET, DEF_SURGE };
