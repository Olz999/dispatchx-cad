// C1 auto allocation. When a Category 1 incident lands on the unallocated stack for the first time, the system sends the
// single nearest suitable vehicle (by road ETA), searching 3 miles, then 6, then 10. Nothing else is ever auto-allocated.
const { hav } = require('../geo/geo');
const MILE = 1609.344;
const TYPES = ['ECFR', 'SRV', 'DCA', 'PPSRV', 'CCSRV', 'OTL'];
const STATUSES = new Set(['AVAILABLE', 'CLEAR', 'TO POST', 'AT POST', 'OOS AVAILABLE']);
const DEFAULTS = { enabled: true, radii: [3, 6, 10], types: TYPES };

const methods = {
  c1Config() {
    const c = this.s.settings.c1Auto || {};
    const radii = Array.isArray(c.radii) && c.radii.length ? c.radii.map((x) => Math.max(0.5, Math.min(50, +x || 0))).filter(Boolean).sort((a, b) => a - b) : DEFAULTS.radii;
    return { enabled: c.enabled !== false, radii, types: DEFAULTS.types };
  },

  /** Called when an incident becomes Category 1 (created that way, or raised to it). Only ever acts once per incident. */
  c1Consider(inc) {
    if (!inc || inc.category !== 1 || inc.autoAllocTried || inc.status === 'CLEARED') return;
    const cfg = this.c1Config(); if (!cfg.enabled) return;
    inc.autoAllocTried = true;
    this.c1Allocate(inc, cfg).catch((e) => this.log('bad', `C1 auto allocation failed for ${inc.id}: ${e && e.message ? e.message : e}`));
  },

  async c1Allocate(inc, cfg) {
    const eligible = () => this.s.resources.filter((r) => (r.service || 'ambulance') === 'ambulance' && STATUSES.has(r.status) && cfg.types.includes(r.type) && !r.incidentId && !r.serviceUntil);
    for (const miles of cfg.radii) {
      const cands = eligible().filter((r) => hav(r.lat, r.lng, inc.lat, inc.lng) <= miles * MILE);
      if (!cands.length) continue;
      let best = null;
      try {
        const full = await this.router.etaFull(cands.map((r) => [r.lat, r.lng]), [inc.lat, inc.lng]);
        cands.forEach((r, i) => { const sec = full[i] && Number.isFinite(full[i].sec) ? full[i].sec : Infinity; if (!best || sec < best.sec) best = { r, sec }; });
      } catch { best = null; }
      if (!best) { const r = cands.sort((a, b) => hav(a.lat, a.lng, inc.lat, inc.lng) - hav(b.lat, b.lng, inc.lat, inc.lng))[0]; best = { r, sec: null }; }
      // Things may have changed while the road times were worked out.
      if (inc.status === 'CLEARED' || inc.dispatchedAt) return;
      if (!STATUSES.has(best.r.status) || best.r.incidentId) { const again = eligible().filter((r) => hav(r.lat, r.lng, inc.lat, inc.lng) <= miles * MILE); if (!again.length) continue; best = { r: again[0], sec: null }; }
      const mins = best.sec != null && Number.isFinite(best.sec) ? ` (about ${Math.max(1, Math.round(best.sec / 60))} min away)` : '';
      this.tl(inc, `C1 auto allocation: nearest suitable resource ${best.r.callsign}${mins}, found within ${miles} miles`);
      const res = this.allocate(inc.id, [best.r.callsign]);
      if (res.ok) { inc.autoAllocated = best.r.callsign; this.log('good', `C1 auto allocation sent ${best.r.callsign} to ${inc.id}.`); this.alert('c1Auto', { text: `${best.r.callsign} auto allocated to ${inc.id}${mins}.`, incidentId: inc.id }); return; }
    }
    if (inc.status === 'CLEARED' || inc.dispatchedAt) return;
    const far = cfg.radii[cfg.radii.length - 1];
    this.tl(inc, `C1 auto allocation: no suitable resource within ${far} miles. Left unallocated`);
    this.log('bad', `C1 auto allocation found no suitable resource within ${far} miles of ${inc.id}.`);
    this.alert('c1AutoFail', { title: 'C1 AUTO ALLOCATION: NO RESOURCE', text: `${inc.id} · nothing suitable within ${far} miles. Allocate manually.`, incidentId: inc.id });
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install, STATUSES, TYPES };
