// Linked incidents across the three services. One call can make several incidents (a stabbing needs police and an
// ambulance, a fire at a disorder needs police and fire). Each has its own stack, target and credits, and the call
// credit is paid only once. A link is only made when the player owns the service it needs, so a player without police
// (or fire) keeps exactly the same calls as before.
const FIRE = require('../../src/shared/fire-incidents.json');
const POL = require('../../src/shared/police-incidents.json');
const SVC_NAME = { ambulance: 'ambulance', fire: 'fire', police: 'police' };
const svcOf = (i) => i.service || 'ambulance';
const FIREBY = Object.fromEntries(FIRE.types.map((t) => [t.id, t]));
const POLBY = Object.fromEntries(POL.types.map((t) => [t.id, t]));

const methods = {
  /** Every incident linked to this one (a job can now have more than one partner). */
  linksOf(inc) { return [...new Set([...(inc.linkedIds || []), ...(inc.linkedId ? [inc.linkedId] : [])])]; },
  /** Joins two incidents. `linkedId` keeps pointing at the first partner, as before. */
  linkPair(a, b) {
    for (const [x, y] of [[a, b], [b, a]]) { x.linkedIds = [...new Set([...(x.linkedIds || []), y.id])]; if (!x.linkedId) x.linkedId = y.id; }
  },
  hasService(sv) { return sv === 'ambulance' ? this.s.stations.some((x) => (x.service || 'ambulance') === 'ambulance') : sv === 'fire' ? this.fireOwned() : this.policeOwned(); },

  /** An ambulance incident at the same place as a fire or police one. */
  createLinkedAmbulance(src, t, link = null) {
    const L = link || t.link, from = svcOf(src);
    if (!this.hasService('ambulance')) { this.tl(src, 'No ambulance cover, so no linked ambulance incident was created'); return null; }
    const Fr = from === 'police' ? 'Police' : 'Fire';
    const amb = this.createIncident({
      category: L.category, addr: { lat: src.lat, lng: src.lng, text: src.location }, complaint: L.complaint,
      patient: { name: 'Unknown', age: 0 }, callerNumber: src.callerNumber, linkedTo: src.id,
      details: { callType: L.complaint, nocCode: '', nocDesc: '', flags: [`Linked to ${Fr}`], callerName: src.details.callerName, callerType: `Passed on by the ${Fr} Service`,
        dob: '', patients: L.people, people: L.people, ageGroup: 'Adult', hazards: src.details.hazards || '', when: 'Just now', description: `Linked to ${from} incident ${src.id}.`, autoTaken: true },
    });
    amb.required = L.required; amb.need = amb.need || null; amb.callAt = src.callAt;
    this.linkPair(src, amb);
    this.tl(amb, `Linked to ${from} incident ${src.id}`); this.tl(src, `Linked ambulance incident ${amb.id} created`);
    this.log('info', `Incident ${amb.id} is linked to ${from} incident ${src.id}.`);
    return amb;
  },
  /** A police incident beside a fire one (RTC with a trapped person). Optional: only if the player has a police station. */
  createLinkedPolice(src, typeId = 'rtc-linked') {
    const t = POLBY[typeId];
    if (!t || !this.hasService('police')) return null;
    const pol = this.createPoliceIncident(t, { lat: src.lat, lng: src.lng, text: src.location }, { fromCall: true, callerName: src.details.callerName, callerNumber: src.callerNumber, linkedTo: src.id });
    pol.details.flags = [...new Set([...(pol.details.flags || []), 'Linked to Fire'])]; pol.details.callerType = 'Passed on by the Fire and Rescue Service'; pol.callAt = src.callAt;
    this.linkPair(src, pol);
    this.tl(pol, `Linked to ${svcOf(src)} incident ${src.id}`); this.tl(src, `Linked police incident ${pol.id} created`);
    this.log('info', `Incident ${pol.id} is linked to ${svcOf(src)} incident ${src.id}.`);
    return pol;
  },
  /** A fire incident beside a police one (a fire at a disorder). Optional: only if the player has a fire station. */
  createLinkedFire(src, typeId = 'building-fire') {
    const t = FIREBY[typeId];
    if (!t || !this.hasService('fire')) return null;
    const fi = this.createFireIncident(t, { lat: src.lat, lng: src.lng, text: src.location }, { fromCall: true, callerName: src.details.callerName, callerNumber: src.callerNumber, noLink: true, linkedTo: src.id });
    fi.details.flags = [...new Set([...(fi.details.flags || []), 'Linked to Police'])]; fi.details.callerType = 'Passed on by the Police Service'; fi.callAt = src.callAt;
    this.linkPair(src, fi);
    this.tl(fi, `Linked to ${svcOf(src)} incident ${src.id}`); this.tl(src, `Linked fire incident ${fi.id} created`);
    this.log('info', `Incident ${fi.id} is linked to ${svcOf(src)} incident ${src.id}.`);
    return fi;
  },
  /** Makes every link an incident type calls for. Done once per incident. */
  makeLinks(inc, t) {
    if (!t || inc.linksMade) return;
    inc.linksMade = true;
    if (t.link) this.createLinkedAmbulance(inc, t);
    if (t.policeLink) this.createLinkedPolice(inc);
    if (t.fireLink && Math.random() < t.fireLink.chance) this.createLinkedFire(inc, t.fireLink.type);
  },
  /** Tell the partners when one half of a linked group closes. */
  noteLinkedClosures() {
    for (const i of this.s.incidents) {
      if (i.status !== 'CLEARED' || i.linkNoted) continue;
      const ids = this.linksOf(i); if (!ids.length) continue;
      i.linkNoted = true;
      for (const id of ids) { const o = this.s.incidents.find((x) => x.id === id); if (o && o.status !== 'CLEARED') this.tl(o, `Linked incident ${i.id} has closed`); }
    }
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install };
