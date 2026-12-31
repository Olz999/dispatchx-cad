const CATALOG = require('../../src/shared/catalog.json');
// Builds game state. Everything the screens show lives in this one object, owned by the main process.

const DEFAULT_SETTINGS = {
  layout: 'comfortable', colour: 'dispatch-dark', accent: null, fontSize: null, layoutCustom: { rowPad: 6, fs: 14, pad: 12, radius: 6 }, cols: {}, timeFormat: '24h', mapDarkTiles: true,
  screenSetup: 'single',                       // single | multi  (multi shows the Screens button)
  mapLayers: { incidents: true, resources: true, ambulance: true, police: true, fire: true, hospitals: true, other: true, routes: true, crow: true },
};
const DEFAULT_RULES = {
  creditsPerCall: 125,
  creditsPerTarget: { 1: 750, 2: 500, 3: 300, 4: 200, 5: 150, 6: 0, 11: 500, 12: 300, 13: 150, 21: 500, 22: 300, 23: 150, 24: 150, 25: 0 },
  econVer: 3,
  targets: { 1: 420, 2: 1080, 3: 7200, 4: 10800, 5: 14400, 6: 0, 11: 600, 12: 1200, 13: 3600, 21: 900, 22: 3600, 23: 86400, 24: 0, 25: 0 },   // seconds from incident creation to first arrival
  timeScale: 1,                                       // multiplies on-scene and hospital times
  atHospitalMin: 3, handoverDurMin: 3,               // minutes at hospital, then in handover, before a crew is clear
  mobileDelaySec: [5, 25],                           // a crew takes this long to turn out after being allocated
  autoMealBreak: true, shiftHours: 12, mealWindowMin: 120, mealBreakMin: 30,
  autoReturn: { enabled: false, minutes: 10 },       // idle CLEAR vehicles go to the nearest post (off by default)
  // Failsafe: calls only appear inside the player's service area.
  coverage: { enabled: true, maxMinutes: 20, maxKm: 15, areaKm: 6, trusts: [] },   // trusts = extra ambulance trusts the player also covers
};

const rnd = (a, b) => a + Math.random() * (b - a);

function makeResource(callsign, type, st, status, extra = {}, now = Date.now()) {
  const j = () => (Math.random() - 0.5) * 0.002;
  return {
    callsign, type, stationId: st.id, station: st.name, status, crew: type === 'DCA' ? 2 : 1,
    incidentId: null, lat: st.lat + j(), lng: st.lng + j(), dest: null, dwellUntil: 0,
    routeLine: null, etaAt: 0, locationText: '', routing: 0,
    shiftStart: now - rnd(0, 90) * 60000, mealTaken: false, breakUntil: 0, preBreak: null, mobileAt: 0, clearSince: 0, ...extra,
  };
}

function makeFleet(stations, perStation = { dca: 4, srv: 1 }, now = Date.now()) {
  const used = new Set(); const out = [];
  const num = () => { let n; do { n = String(Math.floor(100 + Math.random() * 900)); } while (used.has(n)); used.add(n); return n; };
  for (const st of stations) {
    for (let i = 0; i < perStation.dca; i++) out.push(makeResource(num(), 'DCA', st, 'AT POST', {}, now));
    for (let i = 0; i < perStation.srv; i++) out.push(makeResource('C' + num(), 'SRV', st, 'AT POST', {}, now));
  }
  return out;
}

function baseState(now) {
  return {
    version: 3,
    hospitalMode: 'player',
    catalogue: { edits: {}, custom: [], removed: [], seq: 1 },
    operator: { id: '7142', name: 'Operator 7142', username: 'operator7142', avatar: '', created: Date.now(), role: 'Call Taker and Dispatcher' },
    credits: CATALOG.start.credits,
    banners: [], toasts: [],
    clock: { sim: now, real: Date.now(), speed: 1, paused: false },
    region: { id: 'dartford', name: 'Dartford & Thameside', center: [51.445, 0.27], radiusKm: 12 },
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    rules: JSON.parse(JSON.stringify(DEFAULT_RULES)),
    calls: {
      mode: 'manual', backgroundAuto: false, autoTaking: false,
      auto: { callsPerHour: 20, quietSpells: true, eveningPeaks: true, surges: false },
      ringTimeoutSec: 180, maxRinging: 8,
      mods: { quietUntil: 0, nextQuietAt: 0, surgeUntil: 0, nextSurgeAt: 0 },
      queue: [], seq: 1,
    },
    stations: [], hospitals: [], resources: [], incidents: [], events: [],
    stats: { callsHandled: 0, targetsMet: 0, targetsMissed: 0, callsAbandoned: 0 },
    seq: { incident: 1 },
  };
}

// The starting state: no buildings yet. The player places their first station on the map, which brings the starting fleet with it.
function createInitialState(now = Date.now()) {
  const s = baseState(now);
  s.setup = { stage: 'station' };
  s.events = [{ id: 1, t: now, kind: 'info', text: 'Welcome. Place your first ambulance station to begin.' }];
  return s;
}

// A fresh game in a chosen region. The player's settings and rules carry over; credits and the fleet start again.
function newGameState({ region, keep }) {
  const s = baseState(Date.now());
  s.region = { id: region.id, name: region.name, center: region.center, radiusKm: region.radiusKm };
  s.settings = keep.settings; s.rules = keep.rules; s.clock.speed = keep.speed; s.calls.mode = keep.mode;
  s.setup = { stage: 'station' };
  s.events = [{ id: 1, t: s.clock.sim, kind: 'info', text: `New game in ${region.name}. Place your first ambulance station to begin.` }];
  return s;
}

module.exports = { createInitialState, newGameState, DEFAULT_SETTINGS, DEFAULT_RULES };
