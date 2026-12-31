process.env.TZ = 'Europe/London';   // the game clock is real UK time
const { app, BrowserWindow, ipcMain, protocol, net, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { createInitialState } = require('./game/state');
const { createSaves, migrate, VERSION } = require('./game/saves');
const tiles = require('./tiles');
const { createUpdater } = require('./updater');
const { createUserSettings, split: splitSettings } = require('./game/usersettings');
const { Engine } = require('./game/engine');
const { createNet } = require('./net/limiter');
const { createRouter } = require('./geo/router');
const { createLive, createLiveRouter } = require('./geo/live');
const { createRegions } = require('./geo/regions');
const { createAccounts } = require('./accounts');
const { carryOverOldData } = require('./rename');

// Must run before anything reads or writes the player's data folder.
carryOverOldData(app);

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// Custom scheme so every map tile goes through our cache + limiter, never straight to OSM.
protocol.registerSchemesAsPrivileged([
  { scheme: 'osmtile', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

let engine, router, regions, live, world = null, SAVE_FILE, saveTimer = null;
const controllers = new Map();

let saves = null, userSettings = null, lastWrite = 0, lastBackup = Date.now();
function loadState() {
  const saved = saves.readAuto();
  // Personal settings come from their own file. The first time after this was introduced there is no file yet, so the
  // settings inside the old autosave are used and written out.
  const stored = userSettings.read();
  const personal = stored || (saved && saved.settings ? splitSettings(saved.settings).personal : null);
  if (saved) {
    try {
      let s;
      if (saved.version === VERSION) s = migrate(saved, { pause: false, keepSettings: personal });
      else {
        s = createInitialState();      // an older save: keep the player's settings and credits only
        s.settings = { ...s.settings, ...(saved.settings || {}), mapLayers: { ...s.settings.mapLayers, ...(saved.settings?.mapLayers || {}) } };
        if (typeof saved.credits === 'number') s.credits = saved.credits;
        s = migrate(s, { keepSettings: personal });
      }
      userSettings.write(s.settings); return s;
    } catch (e) { console.error('save could not be read', e); }
  }
  const s = migrate(createInitialState(), { keepSettings: personal }); userSettings.write(s.settings); return s;
}
// Rolling automatic backups of the game, kept apart from named saves.
function backupNow(reason) {
  try { const b = (engine.s.settings.backups) || {}; if (b.enabled === false && reason === 'timed') return null; const m = saves.backup(engine.s, reason, Math.max(3, Math.min(50, b.keep || 12))); lastBackup = Date.now(); return m; }
  catch (e) { console.error('backup failed', e); return null; }
}
function writeSave() {
  try { saves.writeAuto(engine.s); lastWrite = Date.now(); if (engine.s.mapData) engine.s.mapData.saves = { autoAt: lastWrite }; } catch (e) { console.error('autosave failed', e); }
}
// Autosave every few seconds while the game runs (the old debounce was reset every second, so it never fired).
function persist() { const a = (engine.s.settings && engine.s.settings.autosave) || {}; if (a.enabled === false) return; if (Date.now() - lastWrite > Math.max(5, Math.min(300, a.seconds || 5)) * 1000) writeSave(); }
let accounts = null;
function linkOperator(acc) {
  if (!engine) return;
  const o = engine.s.operator || (engine.s.operator = {});
  if (acc) { o.id = acc.operatorId; o.name = acc.displayName; o.username = acc.username; o.accountId = acc.id; }
  else o.accountId = null;
}
function broadcast() {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('state:update', engine.s);
}

// Window preferences kept between launches. The main window opens full screen unless the player turned that off.
const winPrefFile = () => path.join(app.getPath('userData'), 'window.json');
function readWinPrefs() { try { return { fullscreen: true, ...JSON.parse(fs.readFileSync(winPrefFile(), 'utf8')) }; } catch { return { fullscreen: true }; } }
function writeWinPrefs(p) { try { fs.writeFileSync(winPrefFile(), JSON.stringify({ ...readWinPrefs(), ...p })); } catch { /* ignore */ } }

function createWindow(route = '/dashboard', displayId = null, main = false) {
  const displays = screen.getAllDisplays();
  const d = displayId != null ? displays.find((x) => x.id === displayId) : null;
  const isInc = route.startsWith('/incident/');
  const win = new BrowserWindow({
    icon: path.join(__dirname, '../build/icon.png'),
    width: isInc ? 1280 : 1600, height: isInc ? 860 : 950,
    x: d ? d.bounds.x + 40 : undefined, y: d ? d.bounds.y + 40 : undefined,
    backgroundColor: '#f8fafc', title: isInc ? 'DispatchX CAD · Incident' : 'DispatchX CAD', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  if (d && !isInc) win.maximize();
  if (main && !d && readWinPrefs().fullscreen) win.setFullScreen(true);
  win.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'F11') { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } });
  if (DEV_URL) win.loadURL(`${DEV_URL}${main ? '?main=1' : ''}#${route}`);
  else win.loadFile(path.join(__dirname, '../dist/index.html'), main ? { hash: route, query: { main: '1' } } : { hash: route });
  return win;
}

// ----- map data -----
function scanAvailable() {
  const out = {};
  try {
    for (const f of fs.readdirSync(path.join(app.getPath('userData'), 'regions'))) {
      if (!f.endsWith('.meta.json')) continue;
      const id = f.replace('.meta.json', '');
      if (!regions.has(id)) continue;
      const m = JSON.parse(fs.readFileSync(regions.metaFile(id), 'utf8'));
      out[id] = { id, name: m.name, center: m.center, radiusKm: m.radiusKm, addresses: m.addresses.length, hospitals: m.buildings.hospital.length, savedAt: m.savedAt };
    }
  } catch {}
  return out;
}

// Hospitals and stations always come from the live lookup when it has them (downloaded map data can miss some).
function mergeLiveBuildings() {
  if (!world || world.live) return;
  if (!world._off) world._off = world.buildings;
  const lb = live.world.buildings, ob = world._off, pick = (k) => (lb[k] && lb[k].length ? lb[k] : ob[k] || []);
  world.buildings = { hospital: pick('hospital'), ambulance: pick('ambulance'), police: pick('police'), fire: pick('fire') };
}

async function loadActiveRegion() {
  const r = engine.s.region;
  live.setAcceptor((areas) => engine.acceptsAreas(areas));
  if (regions.has(r.id)) {
    // Offline roads/addresses were downloaded for this region. Routing still prefers the live service (see geo/live.js).
    await router.load(regions.roadsFile(r.id));
    world = regions.loadWorld(r.id);
    live.start(r); mergeLiveBuildings();
  } else {
    try { await router.unload(); } catch {}
    live.start(r); world = live.world;
  }
  engine.refreshHospitals(); engine.replan();
  engine.detectTrust().then(() => broadcast());
  return true;
}

app.whenReady().then(async () => {
  SAVE_FILE = path.join(app.getPath('userData'), 'save.json');
  saves = createSaves({ dir: path.join(app.getPath('userData'), 'saves'), autoFile: SAVE_FILE, backupDir: path.join(app.getPath('userData'), 'backups') });
  userSettings = createUserSettings({ file: path.join(app.getPath('userData'), 'user-settings.json') });
  const netLayer = createNet({
    cacheDir: path.join(app.getPath('userData'), 'cache'),
    userAgent: `DispatchXCAD/${app.getVersion()} (desktop CAD simulation game)`,
    fetchImpl: (u, i) => net.fetch(u, i),
  });
  const OVERPASS_MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  regions = createRegions({ dir: path.join(app.getPath('userData'), 'regions'), net: netLayer, overpassUrls: OVERPASS_MIRRORS });
  live = createLive({
    net: netLayer, dir: path.join(app.getPath('userData'), 'live'), overpassUrls: OVERPASS_MIRRORS,
    convertBuildings: (els) => regions.convert({ roadEls: [], addrEls: [], bldEls: els }).buildings,
    onChange: () => { if (engine && world) { mergeLiveBuildings(); engine.refreshHospitals(); } },
  });
  router = createLiveRouter(createRouter(), live);
  engine = new Engine({ state: loadState(), router, getWorld: () => world, live });
  engine.s.mapData = { downloads: {}, available: scanAvailable() };
  try { await loadActiveRegion(); } catch (e) { console.error('region load failed', e); }
  // Accounts: local for now. The signed-in account's Operator ID, username and display name become the operator in the game.
  accounts = createAccounts({ file: path.join(app.getPath('userData'), 'accounts.json'), onChange: (acc) => { linkOperator(acc); for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('account:update', acc); broadcast(); } });
  linkOperator(accounts.load());
  engine.bootstrap();

  // Tiles are fetched only when the player actually looks at them. Pre-loading areas is not allowed on tile.openstreetmap.org,
  // so prefetchTiles is kept for a tile provider that permits it and is not called.
  const prefetched = new Set();
  const prefetchTiles = (lat, lng) => {
    for (const z of [14, 15, 16, 17]) {
      const n = 2 ** z, la = (lat * Math.PI) / 180;
      const cx = Math.floor(((lng + 180) / 360) * n), cy = Math.floor(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const key = `${z}/${cx + dx}/${cy + dy}`; if (prefetched.has(key)) continue; prefetched.add(key);
        netLayer.cachedFetch('tile:' + key, `https://tile.openstreetmap.org/${key}.png`, { ttlMs: 14 * 24 * 3600 * 1000, ext: 'png', limits: { host: 'tile-prefetch', perSecond: 4, burst: 4, retries: 1, timeoutMs: 15000 } }).catch(() => {});
      }
    }
    if (prefetched.size > 4000) prefetched.clear();
  };
  const seenIncidents = new Set(engine.s.incidents.map((i) => i.id));
  const watchIncidents = () => { for (const i of engine.s.incidents) if (!seenIncidents.has(i.id)) { seenIncidents.add(i.id); } };

  // osmtile://t/{z}/{x}/{y} -> cached, de-duplicated, rate-limited fetch from tile.openstreetmap.org
  protocol.handle('osmtile', async (req) => {
    const [, z, x, y] = new URL(req.url).pathname.split('/');
    if (![z, x, y].every((n) => /^\d+$/.test(n))) return new Response('bad tile', { status: 400 });
    const src = tiles.resolve(engine.s.settings);                // the chosen tile server (OpenStreetMap unless changed in Settings)
    try {
      const buf = await netLayer.cachedFetch(`tile:${src.id}:${z}/${x}/${y}`, tiles.tileUrl(src, z, x, y), {
        ttlMs: 14 * 24 * 3600 * 1000, ext: 'png',
        limits: { host: 'tiles-' + src.id, perSecond: src.id === 'osm' ? 20 : 40, burst: src.id === 'osm' ? 30 : 60, retries: 3, lifo: true, timeoutMs: 15000 }, signal: req.signal,
      });
      const type = buf[0] === 0xff ? 'image/jpeg' : 'image/png';
      return new Response(buf, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
    } catch { return new Response('tile unavailable', { status: 502 }); }
  });
  // Lets Settings try a tile server before the player relies on it.
  ipcMain.handle('tiles:test', async (_e, settings) => {
    const src = tiles.resolve({ tileSource: settings });
    if (src.fellBack && settings && settings.provider !== 'osm') return { ok: false, error: 'Enter the key or address first.' };
    try { const r = await fetch(tiles.tileUrl(src, 12, 2046, 1362), { headers: { 'User-Agent': `DispatchXCAD/${app.getVersion()} (desktop CAD simulation game)` } }); return r.ok ? { ok: true } : { ok: false, error: `The tile server answered ${r.status}. Check the key.` }; }
    catch { return { ok: false, error: 'The tile server could not be reached.' }; }
  });

  ipcMain.handle('state:get', () => engine.s);
  ipcMain.handle('game:act', async (_e, action) => {
    if (action.type === 'SAVE_RESET') backupNow('newgame');
    const res = await engine.act(action);
    if (action.type === 'SAVE_RESET') await loadActiveRegion();
    persist(); broadcast(); return res;
  });
  // ----- save games -----
  ipcMain.handle('saves:list', () => saves.list());
  ipcMain.handle('saves:create', (_e, name) => { try { return { ok: true, meta: saves.save(engine.s, name) }; } catch (e) { return { ok: false, error: String(e.message || e) }; } });
  ipcMain.handle('saves:rename', (_e, id, name) => { const m = saves.rename(id, name); return m ? { ok: true, meta: m } : { ok: false, error: 'Could not rename that save.' }; });
  ipcMain.handle('saves:duplicate', (_e, id) => { const m = saves.duplicate(id); return m ? { ok: true, meta: m } : { ok: false, error: 'Could not duplicate that save.' }; });
  ipcMain.handle('saves:read', (_e, id) => { const t = saves.readText(id); return t ? { ok: true, text: t } : { ok: false, error: 'Could not read that save.' }; });
  ipcMain.handle('saves:import', (_e, text, name) => { try { return saves.importText(String(text), String(name || '')); } catch (e) { return { ok: false, error: 'That file could not be imported.' }; } });
  ipcMain.handle('saves:delete', (_e, id) => ({ ok: saves.remove(id) }));
  // Puts a loaded save (or backup) in place of the current game. Your personal settings stay as they are.
  const applyLoaded = async (st) => {
    backupNow('load');                                         // the shift being replaced is kept as a backup first
    const keep = splitSettings(engine.s.settings).personal, md = engine.s.mapData;
    engine.s = migrate(st, { pause: false, keepSettings: keep });
    engine.s.mapData = md; engine.routes.clear(); linkOperator(accounts && accounts.current());
    await loadActiveRegion();
    engine.refreshHospitals(); engine.sspInit(); engine.applyCatalogue(); engine.replan(); engine.detectTrust().then(broadcast);
    writeSave(); broadcast(); return { ok: true, paused: !!engine.s.clock.paused };
  };
  ipcMain.handle('saves:load', async (_e, id) => {
    const st = saves.load(id);
    if (!st) return { ok: false, error: 'That save could not be read.' };
    return applyLoaded(st);
  });
  ipcMain.handle('backups:list', () => saves.listBackups());
  ipcMain.handle('backups:now', () => { const m = backupNow('manual'); return m ? { ok: true, meta: m } : { ok: false, error: 'The backup could not be made.' }; });
  ipcMain.handle('backups:restore', async (_e, id) => {
    const st = saves.loadBackup(id);
    if (!st) return { ok: false, error: 'That backup could not be read.' };
    return applyLoaded(st);
  });
  ipcMain.handle('account:rules', () => accounts.rules());
  ipcMain.handle('account:current', () => accounts.current());
  ipcMain.handle('account:available', (_e, f) => accounts.available(f || {}));
  ipcMain.handle('account:suggestOperatorId', () => accounts.suggestOperatorId());
  ipcMain.handle('account:register', (_e, f, o) => accounts.register(f, o));
  ipcMain.handle('account:login', (_e, f) => accounts.login(f));
  ipcMain.handle('account:reset', (_e, f) => accounts.resetPassword(f));
  ipcMain.handle('account:newKey', (_e, f) => accounts.newRecoveryKey(f));
  ipcMain.handle('account:logout', () => accounts.logout());
  ipcMain.handle('account:update', (_e, f) => accounts.updateProfile(f));
  ipcMain.handle('account:password', (_e, f) => accounts.changePassword(f));
  ipcMain.handle('account:email', (_e, f) => accounts.changeEmail(f));
  ipcMain.handle('account:delete', (_e, f) => accounts.deleteAccount(f));
  ipcMain.handle('place:address', async (_e, lat, lng) => { try { return await engine.addressOf(Number(lat), Number(lng)); } catch { return ''; } });
  ipcMain.handle('trusts:list', () => require('./game/trusts').list());
  ipcMain.handle('live:test', async () => { try { return { ok: true, results: await live.test(engine.s.region) }; } catch (e) { return { ok: false, error: String(e.message || e) }; } });
  ipcMain.handle('eta:list', (_e, incidentId) => engine.etaList(incidentId));

  ipcMain.handle('region:presets', () => regions.PRESETS);
  ipcMain.handle('region:search', async (_e, text) => { try { return { ok: true, results: await regions.search(String(text).slice(0, 80)) }; } catch (e) { return { ok: false, error: 'Search failed. Check your internet connection.' }; } });
  ipcMain.handle('region:download', async (_e, region) => {
    const md = engine.s.mapData;
    if (md.downloads[region.id]?.status === 'downloading') return { ok: false, error: 'Already downloading.' };
    md.downloads[region.id] = { status: 'downloading', done: 0, total: 1, message: 'Starting', bytes: 0, rate: 0, elapsedSec: 0, requests: 0, server: '', note: '' };
    const ctl = new AbortController(); controllers.set(region.id, ctl);
    broadcast();
    let lastSent = 0;
    try {
      const res = await regions.download(region, (p) => {
        const d = engine.s.mapData.downloads[region.id]; if (!d) return;
        Object.assign(d, p);
        const now = Date.now(); if (now - lastSent > 250) { lastSent = now; broadcast(); }
      }, { signal: ctl.signal });
      engine.s.mapData.available = scanAvailable();
      engine.s.mapData.downloads[region.id] = { status: 'done', done: 1, total: 1, message: res && res.missing ? `Downloaded, but ${res.missing} of ${res.tiles} small areas were missed because the map servers were busy. Press Download again to fill the gaps.` : 'Done' };
      if (engine.s.region.id === region.id) await loadActiveRegion();
      broadcast(); return { ok: true };
    } catch (e) {
      engine.s.mapData.downloads[region.id] = e.cancelled
        ? { status: 'cancelled', done: 0, total: 1, message: 'Download cancelled. Anything already downloaded is kept.' }
        : { status: 'error', done: 0, total: 1, message: '', error: String(e.message || e) };
      broadcast(); return { ok: false, error: String(e.message || e) };
    } finally { controllers.delete(region.id); }
  });
  ipcMain.handle('region:cancel', (_e, id) => { const c = controllers.get(id); if (c) c.abort(); return true; });
  ipcMain.handle('region:activate', async (_e, region) => {
    // Load the new region's data before the engine builds the new game on top of it.
    engine.s.region = { id: region.id, name: region.name, center: region.center, radiusKm: region.radiusKm };
    await loadActiveRegion();
    if (!regions.has(region.id)) await live.whenBuildings(20000);   // so the new fleet starts at real stations
    const res = await engine.act({ type: 'REGION_NEW_GAME', region });
    await engine.detectTrust();
    engine.replan(); persist(); broadcast(); return res;
  });

  ipcMain.handle('window:fullscreen', (e, { on, remember }) => { const w = BrowserWindow.fromWebContents(e.sender); if (w && on !== null) w.setFullScreen(!!on); if (typeof remember === 'boolean') writeWinPrefs({ fullscreen: remember }); return !!(w && w.isFullScreen()); });
  // ----- updates -----
  const updater = createUpdater({ onChange: (st) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('update:status', st); } });
  ipcMain.handle('update:state', () => updater.state());
  ipcMain.handle('update:check', () => updater.check());
  ipcMain.handle('update:install', () => { try { writeSave(); userSettings.write(engine.s.settings); } catch {} updater.install(); return true; });
  if (updater.startAuto) updater.startAuto();
  ipcMain.handle('app:quit', () => { app.quit(); return true; });
  ipcMain.handle('window:state', (e) => { const w = BrowserWindow.fromWebContents(e.sender); return { fullscreen: !!(w && w.isFullScreen()), startFullscreen: readWinPrefs().fullscreen }; });
  ipcMain.handle('windows:open', (_e, { route, displayId }) => {
    // An incident window or the map is brought forward if it is already open, rather than opening a second copy.
    if (route.startsWith('/incident/') || route === '/map') {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isDestroyed()) continue;
        const h = decodeURIComponent((w.webContents.getURL().split('#')[1]) || '');
        if (h === decodeURIComponent(route)) { if (w.isMinimized()) w.restore(); w.focus(); return true; }
      }
    }
    createWindow(route, displayId); return true;
  });
  ipcMain.handle('displays:list', () => {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d, i) => ({ id: d.id, label: `Display ${i + 1}${d.id === primary ? ' (primary)' : ''}`, size: `${d.size.width}×${d.size.height}` }));
  });

  setInterval(() => { engine.tick(1000); engine.s.mapData.live = live.status(); watchIncidents(); broadcast(); persist(); userSettings.write(engine.s.settings); const bk = engine.s.settings.backups || {}; if (Date.now() - lastBackup > Math.max(5, Math.min(120, bk.minutes || 15)) * 60000) backupNow('timed'); }, 1000);
  createWindow('/dashboard', null, true);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow('/dashboard', null, true); });
});

app.on('before-quit', () => { if (engine) { writeSave(); userSettings.write(engine.s.settings); backupNow('quit'); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
