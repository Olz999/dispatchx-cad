// System Status Plan: manual standby cover. Nothing here moves a resource unless the dispatcher asks for it.
const CAT = require('../../src/shared/catalog.json');
const MIN = 60000;
const POSTS = new Set(CAT.ssp.posts);
const ELIGIBLE = new Set(['CLEAR', 'AVAILABLE', 'AT POST', 'TO POST']);
const LEVELS = CAT.ssp.levels;
const DESCS = { 1: 'Few or no incidents waiting.', 2: 'A normal workload.', 3: 'Incidents are starting to queue.', 4: 'Many incidents are waiting for a vehicle.', 5: 'Severe pressure. Large numbers waiting.' };
const COLOURS = { 1: '#16a34a', 2: '#0284c7', 3: '#d97706', 4: '#ea580c', 5: '#dc2626' };
const THRESH = [0, 1, 2, 4, 6]; // fewest unallocated incidents at which each level starts

const methods = {
  sspInit() {
    const s = this.s;
    s.ssp = { demand: 1, planId: null, levels: { ...LEVELS }, targets: {}, plans: [], seq: 1, ...(s.ssp || {}) };
    s.ssp.levels = { ...LEVELS, ...(s.ssp.levels || {}) };
    s.ssp.descs = { ...DESCS, ...(s.ssp.descs || {}) };
    s.ssp.colours = { ...COLOURS, ...(s.ssp.colours || {}) };
    s.ssp.thresholds = Array.isArray(s.ssp.thresholds) && s.ssp.thresholds.length === 5 ? s.ssp.thresholds : [...THRESH];
    s.ssp.disabled = s.ssp.disabled || [];
    s.ssp.demand = this.demandFor(this.unallocatedCount());
  },
  unallocatedCount() { return this.s.incidents.filter((i) => i.status === 'UNALLOCATED' && !i.pending).length; },
  // Demand is worked out from the number of unallocated incidents. It cannot be set by hand.
  demandFor(n) { const t = this.s.ssp.thresholds; let lv = 1; for (let i = 0; i < 5; i++) if (n >= t[i]) lv = i + 1; return lv; },
  tickDemand(now) {
    const c = this.s.ssp, lvl = this.demandFor(this.unallocatedCount());
    if (!this.dem) this.dem = { pend: lvl, since: now };
    if (lvl !== this.dem.pend) { this.dem.pend = lvl; this.dem.since = now; }
    else if (lvl !== c.demand && now - this.dem.since > 15000) {
      const old = c.demand; c.demand = lvl;
      this.log('info', `Demand level changed from ${c.levels[old]} to ${c.levels[lvl]}.`);
      this.alert('demand', { title: 'DEMAND LEVEL CHANGE', text: `${c.levels[old]} → ${c.levels[lvl]}` });
    }
  },
  sspPosts() { const d = this.s.ssp.disabled || []; return this.s.stations.filter((x) => POSTS.has(x.code) && !d.includes(x.id)); },
  sspTarget(postId, level) {
    const s = this.s, st = s.stations.find((x) => x.id === postId); if (!st) return 0;
    const plan = s.ssp.planId && s.ssp.plans.find((p) => p.id === s.ssp.planId);
    if (plan && Array.isArray(plan.posts) && !plan.posts.includes(postId)) return 0;
    const v = (plan && plan.targets && plan.targets[postId] && plan.targets[postId][level]) ?? (s.ssp.targets[postId] && s.ssp.targets[postId][level]);
    if (typeof v === 'number') return v;
    return (CAT.ssp.defaults[st.code] || [0, 0, 0, 0, 0])[level - 1] || 0;
  },
  sspAssign(callsign, postId) {
    const s = this.s, r = s.resources.find((x) => x.callsign === callsign), post = s.stations.find((x) => x.id === postId);
    if (!r) return { ok: false, error: 'Unknown resource.' };
    if ((r.service || 'ambulance') !== 'ambulance') return { ok: false, error: 'Standby posts are for ambulance resources.' };
    if (!post || !POSTS.has(post.code) || (s.ssp.disabled || []).includes(postId)) return { ok: false, error: 'That is not a standby post. Only Community Response Posts, Ambulance Stations and Make Ready Centres can be used.' };
    if (!ELIGIBLE.has(r.status)) return { ok: false, error: `${callsign} is ${r.status.toLowerCase()} and cannot be given a standby assignment.` };
    if (r.status === 'AT POST' && (r.postId || r.stationId) === postId) return { ok: false, error: `${callsign} is already at ${post.name}.` };
    if (r.status === 'TO POST' && r.dest && r.dest.stationId === postId && r.standbyPostId === postId) return { ok: false, error: `${callsign} is already on its way to ${post.name}.` };
    const used = s.resources.filter((x) => x !== r && (((x.postId || x.stationId) === postId && x.status !== 'END OF SHIFT') || (x.status === 'TO POST' && x.dest && x.dest.stationId === postId)) && x.status !== 'END OF SHIFT').length
      + s.resources.filter((x) => x !== r && x.stationId === postId && x.status === 'END OF SHIFT').length;
    if (used >= this.buildingSpaces(post)) return { ok: false, error: `${post.name} has no free parking spaces.` };
    const from = r.standbyPostId && s.stations.find((x) => x.id === r.standbyPostId);
    this.sendHome(r, { station: post });
    r.standbyPostId = postId; r.standbyArrived = false; r.standbyAt = s.clock.sim;
    this.log('info', `${callsign} assigned to standby at ${post.name}${from ? ` (was ${from.name})` : ''}.`);
    this.alert('sspAssigned', { text: `${callsign} assigned to standby at ${post.name}.`, callsign });
    return { ok: true };
  },
  sspCancel(callsign) {
    const s = this.s, r = s.resources.find((x) => x.callsign === callsign);
    if (!r || !r.standbyPostId) return { ok: false, error: 'That resource has no standby assignment.' };
    const post = s.stations.find((x) => x.id === r.standbyPostId);
    if (r.status === 'TO POST') { this.routes.delete(r.callsign); r.routeLine = null; r.etaAt = 0; r.routing = 0; r.dest = null; r.status = 'AVAILABLE'; r.clearSince = 0; }
    r.standbyPostId = null; r.standbyArrived = false;
    this.log('info', `${callsign} standby assignment${post ? ` at ${post.name}` : ''} cancelled.`);
    this.alert('sspCancelled', { text: `${callsign} standby assignment cancelled.`, callsign });
    return { ok: true };
  },
  sspPlan(planId) {
    const s = this.s;
    if (planId && !s.ssp.plans.find((p) => p.id === planId)) return { ok: false, error: 'Unknown cover plan.' };
    s.ssp.planId = planId || null;
    const p = s.ssp.plans.find((x) => x.id === planId);
    this.log('info', p ? `Cover plan "${p.name}" selected. No resources were moved.` : 'Cover plan cleared. Post defaults apply.');
    return { ok: true };
  },
  sspConfig(a) {
    const s = this.s, c = s.ssp, clamp = (n) => Math.max(0, Math.min(20, Math.round(Number(n) || 0)));
    if (a.levels) for (const k of Object.keys(LEVELS)) if (typeof a.levels[k] === 'string' && a.levels[k].trim()) c.levels[k] = a.levels[k].trim().slice(0, 20);
    if (a.descs) for (const k of Object.keys(LEVELS)) if (typeof a.descs[k] === 'string') c.descs[k] = a.descs[k].trim().slice(0, 80);
    if (a.colours) for (const k of Object.keys(LEVELS)) if (/^#[0-9a-fA-F]{6}$/.test(a.colours[k] || '')) c.colours[k] = a.colours[k];
    if (a.thresholds) { const t = a.thresholds.map((x) => Math.max(0, Math.min(99, Math.round(Number(x) || 0)))); t[0] = 0; for (let i = 1; i < 5; i++) if (t[i] <= t[i - 1]) return { ok: false, error: 'Each level must start at a higher number of unallocated incidents than the one before.' }; c.thresholds = t; }
    if (Array.isArray(a.disabled)) c.disabled = a.disabled.map(String);
    if (a.targets) for (const [pid, row] of Object.entries(a.targets)) { c.targets[pid] = { ...(c.targets[pid] || {}) }; for (const [lv, v] of Object.entries(row)) c.targets[pid][lv] = clamp(v); }
    if (a.plan) {
      const p = a.plan, name = String(p.name || '').trim().slice(0, 40); if (!name) return { ok: false, error: 'Give the plan a name.' };
      let plan = p.id && c.plans.find((x) => x.id === p.id);
      if (!plan) { plan = { id: 'plan' + (c.seq++), name, targets: {}, posts: null, levels: [] }; c.plans.push(plan); }
      plan.name = name;
      if (Array.isArray(p.posts)) plan.posts = p.posts.map(String);
      if (Array.isArray(p.levels)) plan.levels = p.levels.map(Number).filter((n) => n >= 1 && n <= 5);
      if (p.targets) for (const [pid, row] of Object.entries(p.targets)) { plan.targets[pid] = { ...(plan.targets[pid] || {}) }; for (const [lv, v] of Object.entries(row)) plan.targets[pid][lv] = clamp(v); }
      return { ok: true, id: plan.id };
    }
    return { ok: true };
  },
  sspDeletePlan(id) { const c = this.s.ssp; c.plans = c.plans.filter((p) => p.id !== id); if (c.planId === id) c.planId = null; return { ok: true }; },
  // Keeps assignments honest: an incident task removes standby cover, and arrival is recorded.
  tickSsp() {
    const s = this.s;
    for (const r of s.resources) {
      if (!r.standbyPostId) continue;
      const post = s.stations.find((x) => x.id === r.standbyPostId);
      if (!post || !ELIGIBLE.has(r.status)) { r.standbyPostId = null; r.standbyArrived = false; continue; }
      if (r.status === 'TO POST' && !(r.dest && r.dest.stationId === r.standbyPostId)) { r.standbyPostId = null; continue; }
      if (r.status === 'AT POST' && (r.postId || r.stationId) === r.standbyPostId && !r.standbyArrived) {
        r.standbyArrived = true;
        this.log('good', `${r.callsign} is at ${post.name}. Standby cover started.`);
        this.alert('sspArrived', { text: `${r.callsign} is at ${post.name}. Standby cover started.`, callsign: r.callsign });
      }
    }
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install };
