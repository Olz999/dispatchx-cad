'use strict';
// Services (Ambulance now, Fire from Phase 7, Police later). Everything in the game carries a service tag, and an
// incident that needs more than one service only generates when the player has a covering building for each.
// If the player never builds a fire station, every check here passes straight away and the game plays as it always has.
const { hav } = require('../geo/geo');
const CAT = require('../../src/shared/catalog.json');
const SVC = require('../../src/shared/services.json');

const DEFAULT = 'ambulance';
const KNOWN = new Set(Object.keys(SVC.services));
const clean = (x) => (KNOWN.has(x) ? x : DEFAULT);

const buildingService = (code) => clean((CAT.buildings.find((b) => b.code === code) || {}).service);
const vehicleService = (code) => clean((CAT.vehicles.find((v) => v.code === code) || {}).service);
/** Which service a triage group belongs to. Groups with no tag are ambulance calls. */
const groupService = (g) => clean(g && g.service);
/** What a group needs besides its own service: other services, and specific building types that unlock it. */
function groupNeeds(g) {
  const n = (g && g.needs) || {};
  const own = groupService(g);
  const services = Array.from(new Set([own, ...(n.services || [])].map(clean)));
  return { services, buildings: n.buildings || [] };
}
const stationService = (st) => clean(st && (st.service || buildingService(st.code)));
/** True when this group involves only ambulance, so no extra checking is ever needed. */
const ambulanceOnly = (g) => { const n = groupNeeds(g); return n.services.length === 1 && n.services[0] === DEFAULT && !n.buildings.length; };

const methods = {
  /** The player's buildings for one service. `callers` limits it to the ones that generate calls. */
  stationsOfService(service, { callers = false } = {}) {
    const list = (this.s.stations || []).filter((st) => stationService(st) === service);
    const gen = SVC.callBuildings[service];
    return callers && gen ? list.filter((st) => gen.includes(st.code)) : list;
  },
  ownsService(service) { return service === DEFAULT ? true : this.stationsOfService(service).length > 0; },
  /** Whether a point is covered by at least one of these buildings, by the same distance and drive-time rule the ambulance service has always used. */
  async coveredBy(sts, a) {
    const c = this.s.rules.coverage; if (!c || !c.enabled) return sts.length > 0;
    if (!sts.length) return false;
    const near = Math.min(...sts.map((st) => hav(st.lat, st.lng, a.lat, a.lng)));
    if (near > c.maxKm * 1000) return false;
    try {
      const full = await this.router.etaFull(sts.map((st) => [st.lat, st.lng]), [a.lat, a.lng]);
      if (Math.min(...full.map((f) => f.sec)) > c.maxMinutes * 60) return false;
    } catch { /* routing unavailable: the distance check stands */ }
    return true;
  },
  /** Required Services check: does the player have a covering building for every service and building type this group needs? */
  async requiredServicesOk(group, a) {
    const g = typeof group === 'string' ? require('./triage').group(group) : group;
    if (!g || ambulanceOnly(g)) return true;
    const need = groupNeeds(g);
    for (const sv of need.services) {
      if (sv === DEFAULT) continue;              // the ambulance area check is the existing coverage rule, applied to every address
      if (!(await this.coveredBy(this.stationsOfService(sv, { callers: true }), a))) return false;
    }
    for (const code of need.buildings) {
      if (!(await this.coveredBy((this.s.stations || []).filter((st) => st.code === code), a))) return false;
    }
    if (need.services.includes(DEFAULT)) {
      const amb = this.stationsOfService(DEFAULT); if (amb.length && !(await this.coveredBy(amb, a))) return false;
    }
    return true;
  },
  /** Groups that can be generated right now: ambulance ones always, others only when the player owns a building that could attend. */
  groupAllowed(g) {
    if (ambulanceOnly(g)) return true;
    const need = groupNeeds(g);
    for (const sv of need.services) if (sv !== DEFAULT && !this.stationsOfService(sv, { callers: true }).length) return false;
    for (const code of need.buildings) if (!(this.s.stations || []).some((st) => st.code === code)) return false;
    if (need.services.includes(DEFAULT) && !this.stationsOfService(DEFAULT).length) return false;
    return true;
  },
  /** Counts for the System Information page. */
  serviceSummary() {
    const out = {};
    for (const sv of SVC.order) out[sv] = { buildings: this.stationsOfService(sv).length, vehicles: (this.s.resources || []).filter((r) => (r.service || vehicleService(r.type)) === sv).length, incidents: (this.s.incidents || []).filter((i) => i.status !== 'CLEARED' && (i.service || DEFAULT) === sv).length };
    return out;
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install, SVC, DEFAULT, clean, buildingService, vehicleService, groupService, groupNeeds, stationService, ambulanceOnly };
