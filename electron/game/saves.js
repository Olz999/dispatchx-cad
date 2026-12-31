// Saving and loading. The autosave is written atomically (temp file then rename) with a backup copy, so a crash or a
// power cut in the middle of a write can never leave the player with a half-written save.
const fs = require('fs');
const path = require('path');

const VERSION = 3;
const EVENTS = require('../../src/shared/notif-events.json');
const { split: splitSettings } = require('./usersettings');
const DEFAULT_NOTIFICATIONS = {
  bannerSeconds: 10, toastSeconds: 6, toastsEnabled: true, ackMode: 'resolve',
  sounds: { enabled: true, volume: 0.7, bannerVolume: 1, toastVolume: 0.6, emergencyVolume: 1, muteToasts: false, repeatCritical: false, crew: 'emergency', crewOn: true },
  events: Object.fromEntries(EVENTS.map((e) => [e.key, { mode: e.mode, sound: e.sound }])),
};
// Response targets are set by the system. They are not a player setting.
const SOUND_IDS = ['emergency', 'critical', 'priority', 'request', 'change', 'confirm', 'soft', 'none'];
const TARGETS = { 1: 420, 2: 1080, 3: 7200, 4: 10800, 5: 14400, 6: 0, 11: 600, 12: 1200, 13: 3600, 21: 900, 22: 3600, 23: 86400, 24: 0, 25: 0 };   // 11 to 13 are the fire grades, 21 to 25 the police grades

// Moves every game-time stamp in the state by `delta` ms, so the clock can be put back in step with real time
// without ageing anything. Real-time call data and the player's settings are left alone.
function shiftTimes(s, delta, center) {
  if (!delta) return;
  const win = 40 * 86400000;
  const walk = (o) => {
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { if (typeof o[i] === 'number') { if (Math.abs(o[i] - center) < win) o[i] += delta; } else if (o[i] && typeof o[i] === 'object') walk(o[i]); } return; }
    for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'number') { if (Math.abs(v - center) < win) o[k] = v + delta; } else if (v && typeof v === 'object') walk(v); }
  };
  for (const k of Object.keys(s)) {
    if (['settings', 'banners', 'toasts', 'pinned', 'notifLog', 'ui', 'clock', 'mapData'].includes(k)) continue;
    const v = s[k];
    if (k === 'calls' && v) { walk({ mods: v.mods || {} }); const m = v.mods || {}; for (const x of Object.keys(m)) if (typeof m[x] === 'number' && Math.abs(m[x] - center) < win) m[x] += delta; continue; }
    if (v && typeof v === 'object') walk(v);
  }
}

// Everything that only makes sense while the game is running is left out of a save.
function snapshot(s) {
  const { mapData, ui, banners, toasts, pinned, ...rest } = s;
  rest.settings = splitSettings(s.settings).game;   // personal settings live in their own file
  return JSON.stringify(rest);
}

/** Brings any save (or a new state) up to date. `keepSettings` lets the player's own settings win over a loaded save's. */
function migrate(saved, { pause = false, keepSettings = null } = {}) {
  const s = saved;
  s.version = VERSION;
  s.banners = []; s.toasts = []; s.pinned = []; s.outage = 0; s.notifLog = s.notifLog || []; if (s.clock) s.clock.speed = 1;
  // The game clock follows real UK time. A save from earlier is brought forward without ageing its incidents.
  if (s.clock && typeof s.clock.sim === 'number') { const old = s.clock.sim, now = Date.now(); shiftTimes(s, now - old, old); s.clock.sim = now; }
  if (s.rules) { s.rules.targets = { ...TARGETS }; if ((s.rules.econVer || 0) < 3) { s.rules.econVer = 3; s.rules.creditsPerCall = 125; s.rules.creditsPerTarget = { 1: 750, 2: 500, 3: 300, 4: 200, 5: 150, 6: 0 }; } }
  if (s.rules) s.rules.creditsPerTarget = { 11: 500, 12: 300, 13: 150, 21: 500, 22: 300, 23: 150, 24: 150, 25: 0, ...(s.rules.creditsPerTarget || {}) };
  s.ui = {};
  s.settings = { ...(s.settings || {}), ...(keepSettings || {}) };
  const n = s.settings.notifications || {};
  const events = { ...DEFAULT_NOTIFICATIONS.events };
  for (const [k, v] of Object.entries(n.events || {})) if (events[k]) events[k] = { ...events[k], ...v, sound: SOUND_IDS.includes(v.sound) ? v.sound : events[k].sound };
  // Settings from before banners and toasts were separate.
  s.settings.notifications = { bannerSeconds: n.bannerSeconds ?? 10, toastSeconds: n.toastSeconds ?? 6, toastsEnabled: n.toastsEnabled !== false, ackMode: n.ackMode === 'manual' ? 'manual' : 'resolve', sounds: { ...DEFAULT_NOTIFICATIONS.sounds, ...(n.sounds || {}), crew: SOUND_IDS.includes(n.sounds?.crew) ? n.sounds.crew : 'emergency' }, events };
  // Layout and colour are chosen separately. Older saves only had theme and density.
  const st = s.settings;
  if (!st.layout) st.layout = st.density === 'compact' ? 'compact' : 'comfortable';
  if (!st.colour) st.colour = st.theme === 'dark' ? 'dispatch-dark' : st.theme === 'light' ? 'daylight' : 'system';
  if (st.accent === '#7c3aed' && !st.accentChosen) st.accent = null;
  st.layoutCustom = { rowPad: 6, fs: 14, pad: 12, radius: 6, ...(st.layoutCustom || {}) };
  st.cols = st.cols || {};
  s.settings.dispatch = { confirmAllocate: true, ...(s.settings.dispatch || {}) };
  if (s.settings.pauseOnLoad === undefined) s.settings.pauseOnLoad = true;
  if (s.hospitalMode !== 'player') { const H = require('./hospitals'); s.hospitals = (s.hospitals && s.hospitals.length ? H.build(s.region, s.hospitals).map((h) => { const o = s.hospitals.find((x) => x.id === h.id || x.name === h.name) || {}; return H.enrich({ ...h, load: o.load, divertUntil: o.divertUntil }); }) : s.hospitals || []); }
  // Phase 4: buildings and vehicles gained types, parking, rosters and condition.
  s.hospitalMode = s.hospitalMode || 'nhs';
  s.seq = { incident: 1, ...(s.seq || {}) }; s.playerHospitals = s.playerHospitals || [];
  // Phase 7: everything carries a service tag. Saves from before are all ambulance.
  { const SV = require('./services'); for (const st of s.stations || []) st.service = SV.stationService(st); for (const r of s.resources || []) r.service = SV.clean(r.service || SV.vehicleService(r.type)); for (const i of s.incidents || []) { i.service = SV.clean(i.service); if (!i.services) i.services = [i.service.toUpperCase()]; } }
  for (const st of s.stations || []) { st.code = st.code || 'STANDARD'; st.spaces = st.spaces ?? 10; st.upgrades = { parking: 0, wash: 0, fuel: 0, workshop: 0, ...(st.upgrades || {}) }; }
  (s.resources || []).forEach((r, i) => { if (r.shiftOffset == null) { r.shiftOffset = (i % 8) * 15; r.staffing = r.staffing || 'both'; r.shiftEnd = 0; } if (r.fuel == null) { r.fuel = 100; r.clean = 100; r.health = 100; } r.serviceUntil = 0; });
  s.operator = { id: '7142', name: 'Operator 7142', username: 'operator' + ((s.operator && s.operator.id) || '7142'), avatar: '', created: Date.now(), role: 'Call Taker and Dispatcher', ...(s.operator || {}) };
  s.catalogue = { edits: {}, custom: [], removed: [], seq: 1, ...(s.catalogue || {}) };
  if (s.calls) s.calls.history = s.calls.history || [];
  s.stats = { callsHandled: 0, targetsMet: 0, targetsMissed: 0, callsAbandoned: 0, respTotal: 0, respCount: 0, ...(s.stats || {}) };
  for (const r of s.resources || []) {
    if (r.status === 'TO SCENE') r.status = 'MOBILE';
    if (r.status === 'OOS') r.status = 'OOS UNAVAILABLE';
    if (r.oosReason === 'Manager On Call') r.oosReason = 'Manager On-Call';
    r.routing = 0; r.routeLine = null; r.etaAt = 0;
  }
  // Calls that were ringing belong to a moment that has passed; drop them quietly rather than counting them as abandoned.
  if (s.calls) s.calls.queue = (s.calls.queue || []).filter((c) => c.state !== 'ringing');
  if (s.clock) { s.clock.real = Date.now(); s.clock.paused = false; }
  return s;
}

function createSaves({ dir, autoFile, backupDir }) {
  fs.mkdirSync(dir, { recursive: true });
  if (backupDir) fs.mkdirSync(backupDir, { recursive: true });
  const slotFile = (id) => path.join(dir, `${id}.json`);

  function writeAtomic(file, text) {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, text);
    try { if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); } catch {}
    fs.renameSync(tmp, file);
  }
  function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  const summary = (s) => ({
    region: s.region?.name || '', credits: s.credits, gameTime: s.clock?.sim || 0,
    incidents: (s.incidents || []).filter((i) => i.status !== 'CLEARED').length, resources: (s.resources || []).length,
    callsHandled: s.stats?.callsHandled || 0,
  });

  const BK = /^backup-\d+-[a-z]+\.json$/;
  return {
    // ---------- automatic backups: a rolling set of copies of the game, kept apart from named saves ----------
    /** Copies the game into the backup folder and keeps only the newest `keep`. `reason` is a short word: timed, quit, load, newgame. */
    backup(state, reason = 'timed', keep = 10) {
      if (!backupDir) return null;
      const id = `backup-${Date.now()}-${String(reason).replace(/[^a-z]/g, '') || 'timed'}`;
      const meta = { id, name: 'Automatic backup', savedAt: Date.now(), version: VERSION, reason, ...summary(state) };
      writeAtomic(path.join(backupDir, id + '.json'), JSON.stringify({ meta, state: JSON.parse(snapshot(state)) }));
      const all = fs.readdirSync(backupDir).filter((f) => BK.test(f)).sort();
      for (const f of all.slice(0, Math.max(0, all.length - Math.max(1, keep)))) { try { fs.unlinkSync(path.join(backupDir, f)); fs.unlinkSync(path.join(backupDir, f + '.bak')); } catch {} }
      return meta;
    },
    listBackups() {
      if (!backupDir) return [];
      const out = [];
      for (const f of fs.readdirSync(backupDir)) { if (!BK.test(f)) continue; try { const j = readJson(path.join(backupDir, f)); if (j && j.meta) out.push(j.meta); } catch {} }
      return out.sort((a, b) => b.savedAt - a.savedAt);
    },
    loadBackup(id) {
      if (!backupDir || !/^backup-\d+-[a-z]+$/.test(id)) return null;
      try { const j = readJson(path.join(backupDir, id + '.json')); return j && j.state ? j.state : null; } catch { return null; }
    },
    writeAuto(state) { writeAtomic(autoFile, snapshot(state)); },
    /** The autosave, falling back to its backup if the main file is missing or damaged. Null when there is neither. */
    readAuto() {
      for (const f of [autoFile, autoFile + '.bak']) {
        try { const s = readJson(f); if (s && s.resources && s.clock) return s; } catch {}
      }
      return null;
    },
    list() {
      const out = [];
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith('.json')) continue;
        try { const j = readJson(path.join(dir, f)); if (j && j.meta) out.push(j.meta); } catch {}
      }
      return out.sort((a, b) => b.savedAt - a.savedAt);
    },
    save(state, name) {
      const id = 'save-' + Date.now().toString(36);
      const meta = { id, name: String(name || 'Saved game').slice(0, 60), savedAt: Date.now(), version: VERSION, ...summary(state) };
      writeAtomic(slotFile(id), JSON.stringify({ meta, state: JSON.parse(snapshot(state)) }));
      return meta;
    },
    load(id) {
      if (!/^save-[a-z0-9]+$/.test(id)) return null;
      try { const j = readJson(slotFile(id)); return j && j.state ? j.state : null; } catch { return null; }
    },
    rename(id, name) {
      if (!/^save-[a-z0-9]+$/.test(id)) return false;
      try { const j = readJson(slotFile(id)); j.meta.name = String(name || '').trim().slice(0, 60) || j.meta.name; writeAtomic(slotFile(id), JSON.stringify(j)); return j.meta; } catch { return false; }
    },
    duplicate(id) {
      if (!/^save-[a-z0-9]+$/.test(id)) return false;
      try { const j = readJson(slotFile(id)); const nid = 'save-' + Date.now().toString(36); j.meta = { ...j.meta, id: nid, name: (j.meta.name + ' (copy)').slice(0, 60), savedAt: Date.now() }; writeAtomic(slotFile(nid), JSON.stringify(j)); return j.meta; } catch { return false; }
    },
    readText(id) { if (!/^save-[a-z0-9]+$/.test(id)) return null; try { return fs.readFileSync(slotFile(id), 'utf8'); } catch { return null; } },
    importText(text, name) {
      let j; try { j = JSON.parse(text); } catch { return { ok: false, error: 'That file is not a DispatchX CAD save.' }; }
      const st = j && (j.state || (j.resources && j.clock ? j : null));
      if (!st || !st.resources || !st.clock) return { ok: false, error: 'That file is not a DispatchX CAD save.' };
      const id = 'save-' + Date.now().toString(36);
      const meta = { id, name: String((j.meta && j.meta.name) || name || 'Imported save').slice(0, 52) + ' (imported)', savedAt: Date.now(), version: st.version || 0, ...summary(st) };
      writeAtomic(slotFile(id), JSON.stringify({ meta, state: st })); return { ok: true, meta };
    },
    remove(id) {
      if (!/^save-[a-z0-9]+$/.test(id)) return false;
      try { fs.unlinkSync(slotFile(id)); try { fs.unlinkSync(slotFile(id) + '.bak'); } catch {} return true; } catch { return false; }
    },
  };
}

module.exports = { createSaves, migrate, snapshot, shiftTimes, DEFAULT_NOTIFICATIONS, TARGETS, EVENTS, VERSION };
