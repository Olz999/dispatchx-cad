'use strict';
// Personal settings (theme, layout, notifications, column widths and so on) are kept in their own file, apart from
// the game. They follow the player to every save, and a save file holds game data only, so sharing or loading a
// save never changes how the CAD looks or sounds.
const fs = require('fs');

// Settings that belong to a particular game, not to the person playing it.
const GAME_KEYS = ['shiftsEnabled', 'buildingIcons', 'buildingTypeIcons'];

const split = (settings) => {
  const personal = {}, game = {};
  for (const [k, v] of Object.entries(settings || {})) (GAME_KEYS.includes(k) ? game : personal)[k] = v;
  return { personal, game };
};

function createUserSettings({ file }) {
  let last = '';
  const readFile = (f) => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return j && typeof j === 'object' && j.settings ? j.settings : null; } catch { return null; } };
  return {
    /** The saved personal settings, falling back to the backup copy. Null the first time (nothing saved yet). */
    read() { const s = readFile(file) || readFile(file + '.bak'); if (s) last = JSON.stringify(s); return s; },
    /** Writes the personal part of `settings` if it changed since the last write. Returns true when it wrote. */
    write(settings) {
      const { personal } = split(settings), text = JSON.stringify(personal);
      if (text === last) return false;
      try {
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify({ version: 1, savedAt: Date.now(), settings: personal }));
        try { if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak'); } catch {}
        fs.renameSync(tmp, file); last = text; return true;
      } catch (e) { console.error('personal settings could not be saved', e); return false; }
    },
  };
}
module.exports = { createUserSettings, split, GAME_KEYS };
