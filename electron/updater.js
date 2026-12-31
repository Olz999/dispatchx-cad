'use strict';
// Automatic updates. Looks for a newer version online, downloads it quietly and installs it when the game is closed,
// so everybody ends up on the same version. Only runs in the installed app, never when started from the source folder.
// If the update library is missing or the update server cannot be reached, the game carries on as normal.
const { app } = require('electron');

// Bumped whenever two copies of the game could not play together online even if both are up to date.
const NET_PROTOCOL = 1;

function createUpdater({ onChange }) {
  const state = { status: 'idle', current: app.getVersion(), latest: null, percent: 0, message: '', checkedAt: 0, supported: false, protocol: NET_PROTOCOL };
  let au = null;
  const set = (patch) => { Object.assign(state, patch); try { onChange && onChange({ ...state }); } catch {} };
  if (!app.isPackaged) { state.message = 'Updates only work in the installed game.'; return { state: () => ({ ...state }), check: async () => ({ ...state }), install() {} }; }
  try { au = require('electron-updater').autoUpdater; } catch { state.message = 'The update component is not installed.'; return { state: () => ({ ...state }), check: async () => ({ ...state }), install() {} }; }
  state.supported = true;
  au.autoDownload = true; au.autoInstallOnAppQuit = true; au.allowPrerelease = false;
  au.on('checking-for-update', () => set({ status: 'checking', message: 'Checking for updates…' }));
  au.on('update-available', (i) => set({ status: 'downloading', latest: i.version, percent: 0, message: `Version ${i.version} is downloading…` }));
  au.on('update-not-available', () => set({ status: 'current', latest: state.current, message: 'You have the latest version.', checkedAt: Date.now() }));
  au.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent || 0) }));
  au.on('update-downloaded', (i) => set({ status: 'ready', latest: i.version, percent: 100, message: `Version ${i.version} is ready. It installs when you close the game, or install it now.`, checkedAt: Date.now() }));
  au.on('error', (e) => set({ status: 'error', message: 'Could not check for updates. Check your internet connection.', checkedAt: Date.now() }));
  const check = async () => { try { await au.checkForUpdates(); } catch { set({ status: 'error', message: 'Could not check for updates. Check your internet connection.', checkedAt: Date.now() }); } return { ...state }; };
  return {
    state: () => ({ ...state }),
    check,
    /** Closes the game, installs the downloaded update without showing the installer, and reopens the game. */
    install() { try { au.quitAndInstall(true, true); } catch {} },
    startAuto() { setTimeout(check, 15000); setInterval(check, 4 * 3600 * 1000); },
  };
}
module.exports = { createUpdater, NET_PROTOCOL };
