'use strict';
// Automatic updates. Looks for a newer version online, downloads it quietly and installs it when the game is closed,
// so everybody ends up on the same version. Only runs in the installed app, never when started from the source folder.
// If the update library is missing or the update server cannot be reached, the game carries on as normal.
const { app, BrowserWindow } = require('electron');
const fs = require('fs'); const path = require('path');

// Bumped whenever two copies of the game could not play together online even if both are up to date.
const NET_PROTOCOL = 1;

function createUpdater({ onChange }) {
  const state = { status: 'idle', current: app.getVersion(), latest: null, percent: 0, message: '', checkedAt: 0, supported: false, protocol: NET_PROTOCOL };
  let au = null;
  const log = (m) => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'update.log'), `${new Date().toISOString()} ${m}\n`); } catch {} };
  // Once a version has downloaded, later checks must never wipe the 'ready' state.
  const set = (patch) => { if (state.status === 'ready' && ['checking', 'current', 'error'].includes(patch.status)) { log('ignored ' + patch.status + ' while ready'); return; } setNow(patch); };
  const setNow = (patch) => { Object.assign(state, patch); try { onChange && onChange({ ...state }); } catch {} };
  if (!app.isPackaged) { state.message = 'Updates only work in the installed game.'; return { state: () => ({ ...state }), check: async () => ({ ...state }), install() {} }; }
  try { au = require('electron-updater').autoUpdater; } catch { state.message = 'The update component is not installed.'; return { state: () => ({ ...state }), check: async () => ({ ...state }), install() {} }; }
  state.supported = true; log(`start v${state.current}`);
  au.autoDownload = true; au.autoInstallOnAppQuit = true; au.allowPrerelease = false;
  au.on('checking-for-update', () => set({ status: 'checking', message: 'Checking for updates…' }));
  au.on('update-available', (i) => { log('available ' + i.version); set({ status: 'downloading', latest: i.version, percent: 0, message: `Version ${i.version} is downloading…` }); });
  au.on('update-not-available', () => set({ status: 'current', latest: state.current, message: 'You have the latest version.', checkedAt: Date.now() }));
  au.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent || 0) }));
  au.on('update-downloaded', (i) => { log('downloaded ' + i.version); set({ status: 'ready', latest: i.version, percent: 100, message: `Version ${i.version} is ready. It installs when you close the game, or install it now.`, checkedAt: Date.now() }); });
  au.on('error', (e) => { log('error ' + (e && e.message)); set({ status: 'error', message: 'Could not check for updates. Check your internet connection.', checkedAt: Date.now() }); });
  let last = 0;
  const check = async () => { last = Date.now(); log('check'); try { await au.checkForUpdates(); } catch { set({ status: 'error', message: 'Could not check for updates. Check your internet connection.', checkedAt: Date.now() }); } return { ...state }; };
  return {
    state: () => ({ ...state }),
    check,
    /** Closes the game, installs the downloaded update without showing the installer, and reopens the game. */
    install() { try { au.quitAndInstall(true, true); } catch {} },
    startAuto() {
      setTimeout(check, 15000);
      setInterval(check, 10 * 60 * 1000);   // so a release published while the game is open is noticed within minutes
      app.on('browser-window-focus', () => { if (Date.now() - last > 2 * 60 * 1000) check(); });
    },
  };
}
module.exports = { createUpdater, NET_PROTOCOL };
