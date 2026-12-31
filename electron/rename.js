'use strict';
// The game was called VECTOR CAD until v0.7.2. Windows keeps a game's data in a folder named after it, so the first start
// under the new name copies everything across. The old folder is only ever read, never changed or deleted.
const fs = require('fs');
const path = require('path');

const OLD_NAME = 'VECTOR CAD';
const MARKER = 'carried-over.json';
// Browser caches and lock files are rebuilt by themselves and can be locked, so they are not copied.
const SKIP = new Set(['cache_data', 'code cache', 'gpucache', 'dawncache', 'dawngraphitecache', 'dawnwebgpucache', 'shadercache', 'grshadercache', 'graphitedawncache', 'crashpad', 'lockfile', 'singletonlock', 'singletoncookie', 'singletonsocket', 'lock', MARKER]);
// Losing any of these would lose the player's progress, account or settings.
const VITAL = ['save.json', 'saves', 'backups', 'user-settings.json', 'accounts.json'];

function copyTree(from, to) {
  fs.cpSync(from, to, { recursive: true, force: true, preserveTimestamps: true, filter: (src) => src === from || !SKIP.has(path.basename(src).toLowerCase()) });
}

/** Returns 'none' | 'done' | 'copied' | 'fallback'. */
function carryOver(oldDir, newDir) {
  const marker = path.join(newDir, MARKER);
  if (fs.existsSync(marker)) return 'done';
  const finish = (from) => { fs.mkdirSync(newDir, { recursive: true }); fs.writeFileSync(marker, JSON.stringify({ from, at: new Date().toISOString() })); };
  if (!fs.existsSync(oldDir)) { finish(null); return 'none'; }
  fs.mkdirSync(newDir, { recursive: true });
  for (const name of VITAL) if (fs.existsSync(path.join(oldDir, name))) copyTree(path.join(oldDir, name), path.join(newDir, name));
  for (const name of fs.readdirSync(oldDir)) {
    if (VITAL.includes(name) || SKIP.has(name.toLowerCase())) continue;
    try { copyTree(path.join(oldDir, name), path.join(newDir, name)); } catch (e) { console.error('could not copy', name, e.message); }
  }
  finish(oldDir); return 'copied';
}

function carryOverOldData(app) {
  const oldDir = path.join(app.getPath('appData'), OLD_NAME);
  try { return carryOver(oldDir, app.getPath('userData')); }
  catch (e) {
    // Vital data could not be copied (for example the old game is still open). Play from the old folder this time so
    // nothing appears lost, and try the copy again on the next start.
    console.error('could not carry over the old data', e);
    if (fs.existsSync(oldDir)) app.setPath('userData', oldDir);
    return 'fallback';
  }
}
module.exports = { carryOverOldData, carryOver };
