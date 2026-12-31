'use strict';
// Custody: a police job that ends in an arrest works like an ambulance job that ends in a hospital transport.
// The dispatcher chooses a Custody Suite, a suitable vehicle takes the prisoner(s), and the crew go
// TRANSPORTING -> AT CUSTODY -> BOOKING IN -> CLEAR. Cells fill up and empty over time.
// A calm single arrest can go in a car. Violent people and groups need a Police Van.
const POL = require('../../src/shared/police-incidents.json');
const CAT = require('../../src/shared/catalog.json');
const { hav } = require('../geo/geo');
const MIN = 60000;
const rnd = (a, b) => a + Math.random() * (b - a);
const CARS = new Set(['IRV', 'TC', 'ATC']);
const ARREST = POL.economy.custody;
const isSuite = (st) => st && st.code === 'CUSTODY';

const methods = {
  custodySuites() { return (this.s.stations || []).filter(isSuite); },
  custodyTotal(st) { const b = CAT.buildings.find((x) => x.code === 'CUSTODY') || {}; return (b.cells || 0) + 5 * ((st.upgrades && st.upgrades.cells) || 0); },
  custodyFree(st) { return Math.max(0, this.custodyTotal(st) - (st.cellsIn || []).length); },
  /** Decided when the first crew arrives: does the job end in an arrest, how many people, and is anyone violent? */
  policeRollArrest(inc) {
    inc.arrestRolled = true;
    const t = this.policeType(inc.typeId), a = t && t.arrest;
    if (!a || !this.custodySuites().length || Math.random() >= a.chance) return;
    const people = Math.round(rnd(a.people[0], a.people[1])), violent = Math.random() < a.violent;
    inc.arrest = { people, violent, needVan: violent || people > 1 };
  },
  /** Can this vehicle carry the prisoner(s) of this incident? */
  canCarry(res, inc) { return res.type === 'PVAN' ? inc.arrest.people <= ARREST.vanCapacity : (!inc.arrest.needVan && CARS.has(res.type)); },
  custodyDecisionWanted(inc) { return !!inc.arrest && !inc.custodyState; },

  /** Called for each crew that has finished work on a police incident. Handles the arrest, the decision and loading the prisoner(s). */
  policeCustodyStep(res, inc) {
    const sim = this.s.clock.sim;
    if (!inc.custodyState) {
      inc.custodyState = 'pending'; inc.custodyAt = sim; inc.remindAt = sim + 5 * MIN;
      const n = inc.arrest.people;
      this.tl(inc, `${res.callsign} reports ${n === 1 ? 'an arrest' : n + ' arrests'}${inc.arrest.violent ? ', violent' : ''}. Awaiting a custody decision`);
      this.addFlag(inc, 'Custody Decision Required');
      this.alert('transport', { title: 'CUSTODY DECISION', text: `${res.callsign} has made ${n === 1 ? 'an arrest' : n + ' arrests'} at ${inc.id}. Choose a Custody Suite.`, incidentId: inc.id, callsign: res.callsign });
    }
    if (inc.custodyState === 'pending') {
      res.dwellUntil = sim + 4000;
      if (sim >= inc.remindAt) { inc.remindAt = sim + 5 * MIN; this.alert('transport', { text: `${res.callsign} is still waiting for a custody decision at ${inc.id}.`, incidentId: inc.id, callsign: res.callsign }); }
      return;
    }
    if (inc.custodyState === 'release') { this.clearInPlace(res, inc); return; }
    // Taking the prisoner(s) to custody.
    if (inc.conveyingBy) { this.clearInPlace(res, inc); return; }   // the prisoner has gone with another vehicle
    const scene = this.s.resources.filter((r) => r.incidentId === inc.id && r.status === 'AT SCENE');
    if (this.canCarry(res, inc)) {
      if (!res.loadUntil) { res.loadUntil = sim + 60000; res.dwellUntil = res.loadUntil; this.tl(inc, `${res.callsign} is securing ${inc.arrest.people === 1 ? 'the prisoner' : 'the prisoners'} for transport`); return; }
      res.loadUntil = 0;
      inc.conveyingBy = res.callsign; res.status = 'TRANSPORTING'; res.dest = null;
      this.routes.delete(res.callsign); res.routing = 0; this.ensureDest(res); this.plan(res);
      this.tl(inc, `${res.callsign} conveying to ${inc.custodyName}`);
      this.log('info', `${res.callsign} conveying from ${inc.id} to ${inc.custodyName}.`); this.alert('transporting', { text: `${res.callsign} conveying to custody from ${inc.id}.`, incidentId: inc.id });
      this.dropFlag(inc, 'Police Van Required');
      return;
    }
    if (scene.some((r) => r !== res && this.canCarry(r, inc))) { res.dwellUntil = sim + 4000; return; }   // another vehicle on scene will take them
    // Nobody here can carry them. A Police Van has to be sent.
    if (!inc.vanRequested) {
      inc.vanRequested = true; this.addFlag(inc, 'Police Van Required');
      this.tl(inc, `${inc.arrest.violent ? 'A violent arrest' : 'More than one prisoner'} needs a Police Van. One has been requested`);
      this.alert('transport', { title: 'POLICE VAN REQUIRED', text: `${inc.id} needs a Police Van to take ${inc.arrest.people === 1 ? 'the prisoner' : 'the prisoners'} to custody.`, incidentId: inc.id });
    }
    res.dwellUntil = sim + 5000;
  },

  /** Dispatcher: release on scene (no arrest after all, or no further action). */
  custodyRelease(incidentId) {
    const inc = this.s.incidents.find((i) => i.id === incidentId), sim = this.s.clock.sim;
    if (!inc || inc.status === 'CLEARED') return { ok: false, error: 'That incident is closed.' };
    if (inc.conveyingBy || (inc.custodyState !== 'pending' && inc.custodyState !== 'custody')) return { ok: false, error: 'There is no custody decision that can be changed on this incident.' };
    inc.custodyState = 'release'; this.dropFlag(inc, 'Police Van Required'); this.dropFlag(inc, 'Custody Decision Required');
    this.tl(inc, 'Dispatcher authorised release on scene. No further action'); this.log('info', `Incident ${inc.id}: released on scene.`);
    for (const r of this.s.resources) if (r.incidentId === inc.id && r.status === 'AT SCENE') r.dwellUntil = sim + rnd(30, 60) * 1000;
    return { ok: true };
  },
  /** Dispatcher: take them to this Custody Suite. */
  custodyConfirm(incidentId, suiteId) {
    const inc = this.s.incidents.find((i) => i.id === incidentId), sim = this.s.clock.sim;
    if (!inc || inc.status === 'CLEARED') return { ok: false, error: 'That incident is closed.' };
    if (inc.conveyingBy) return { ok: false, error: 'The prisoner is already on the way. The destination cannot be changed during transport.' };
    if (inc.custodyState !== 'pending' && inc.custodyState !== 'custody') return { ok: false, error: 'There is no custody decision waiting on this incident.' };
    const st = this.custodySuites().find((x) => x.id === suiteId); if (!st) return { ok: false, error: 'Choose a Custody Suite.' };
    this.dropFlag(inc, 'Custody Decision Required');
    inc.custodyState = 'custody'; inc.custodyId = st.id; inc.custodyName = st.name;
    this.tl(inc, `Dispatcher confirmed custody at ${st.name}`); this.log('info', `Incident ${inc.id}: custody at ${st.name} confirmed.`);
    for (const r of this.s.resources) if (r.incidentId === inc.id && r.status === 'AT SCENE') r.dwellUntil = sim;
    return { ok: true, custody: st.name };
  },
  custodyDest(res, inc) {
    const st = (inc && inc.custodyId && this.s.stations.find((x) => x.id === inc.custodyId)) || this.custodySuites().sort((a, b) => hav(res.lat, res.lng, a.lat, a.lng) - hav(res.lat, res.lng, b.lat, b.lng))[0];
    if (!st) return null;
    if (inc) { inc.custodyId = st.id; inc.custodyName = st.name; }
    return { lat: st.lat, lng: st.lng, kind: 'custody', name: st.name, stationId: st.id };
  },
  /** The crew reach the custody suite. If there are not enough free cells they wait in the queue. */
  arriveAtCustody(res, inc) {
    const st = this.s.stations.find((x) => x.id === (inc && inc.custodyId)) || null;
    res.status = 'AT CUSTODY'; res.dest = null; res.hospitalName = st ? st.name : 'Custody'; res.hospitalId = null; res.custodyId = st ? st.id : null;
    res.cellsNeeded = inc && inc.arrest ? inc.arrest.people : 1; res.dwellUntil = 0;
    this.tl(inc, `Resource ${res.callsign} arrived at ${res.hospitalName}`);
    this.tickCustody();
  },
  /** Each second: free cells, move waiting crews into booking in, and finish booking in. Also keeps cell figures on each suite. */
  tickCustody() {
    const s = this.s, sim = s.clock.sim, ts = s.rules.timeScale || 1;
    for (const st of this.custodySuites()) {
      st.cellsIn = (st.cellsIn || []).filter((c) => c.until > sim);
      const queue = s.resources.filter((r) => r.status === 'AT CUSTODY' && r.custodyId === st.id).sort((a, b) => (a.custodyArrived || 0) - (b.custodyArrived || 0));
      for (const r of queue) {
        if (!r.custodyArrived) r.custodyArrived = sim;
        if (this.custodyFree(st) < r.cellsNeeded) {   // wait for cells to empty
          if (!r.custodyWaitNoted) { r.custodyWaitNoted = true; this.tl(this.incidentOf(r), `${st.name} is full. ${r.callsign} is waiting for a cell`); }
          continue;
        }
        const inc = this.incidentOf(r), len = rnd(ARREST.cellMinutes[0], ARREST.cellMinutes[1]) * MIN * ts;
        for (let i = 0; i < r.cellsNeeded; i++) st.cellsIn.push({ until: sim + len, inc: inc ? inc.id : null });
        r.status = 'BOOKING IN'; r.dwellUntil = sim + rnd(ARREST.bookingMinutes[0], ARREST.bookingMinutes[1]) * MIN * ts; r.custodyArrived = 0; r.custodyWaitNoted = false;
        this.tl(inc, `Resource ${r.callsign} began booking in at ${st.name}`);
        if (inc && !inc.custodyPaid) { inc.custodyPaid = true; const c = ARREST.bookingCredits; this.earn(c); this.log('good', `${r.callsign}: booked in at ${st.name}. +${c} credits.`); }
      }
      st.cellsUsed = st.cellsIn.length; st.cellsTotal = this.custodyTotal(st);
    }
  },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install };
