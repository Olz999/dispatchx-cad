// The Nature of Call catalogue. The built-in entries never change on disk: the player's edits, removed entries and
// custom entries live in the game state (s.catalogue) and are applied on top. A custom entry borrows the questions and
// caller behaviour of the built-in entry it is based on.
const TRI = require('./triage');
const clean = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const list = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => clean(x, 40)).filter(Boolean).slice(0, 20);

const methods = {
  applyCatalogue() { TRI.applyCatalogue(this.s.catalogue); },
  catSave({ id, entry }) {
    const c = (this.s.catalogue ||= { edits: {}, custom: [], removed: [], seq: 1 }), e = entry || {};
    const label = clean(e.label, 60); if (!label) return { ok: false, error: 'Give the nature of call a name.' };
    const cat = Math.round(Number(e.cat)); if (!(cat >= 1 && cat <= 6)) return { ok: false, error: 'Choose a default category.' };
    const all = TRI.allGroups();
    const code = clean(e.code, 12).toUpperCase(); if (!code) return { ok: false, error: 'Give the nature of call an identifier.' };
    if (all.some((g) => g.code === code && g.id !== id)) return { ok: false, error: `The identifier ${code} is already used.` };
    const fields = { label, code, desc: clean(e.desc, 200), cat, terms: list(e.terms), alt: list(e.alt), grp: clean(e.grp, 40), enabled: e.enabled !== false };
    const custom = id && c.custom.find((x) => x.id === id);
    if (custom) { Object.assign(custom, fields); }
    else if (id && TRI.baseGroup(id)) { c.edits[id] = { ...(c.edits[id] || {}), ...fields }; }
    else if (!id) {
      const base = TRI.baseGroup(e.baseId); if (!base) return { ok: false, error: 'Choose an existing nature of call to base this one on. It supplies the triage questions.' };
      c.custom.push({ id: 'custom-' + (c.seq++), baseId: base.id, ...fields });
    } else return { ok: false, error: 'Unknown nature of call.' };
    this.applyCatalogue(); return { ok: true };
  },
  catDelete(id) {
    const c = (this.s.catalogue ||= { edits: {}, custom: [], removed: [], seq: 1 });
    if (c.custom.some((x) => x.id === id)) c.custom = c.custom.filter((x) => x.id !== id);
    else if (TRI.baseGroup(id)) { delete c.edits[id]; if (!c.removed.includes(id)) c.removed.push(id); }
    else return { ok: false, error: 'Unknown nature of call.' };
    this.applyCatalogue(); return { ok: true };
  },
  catRestoreOne(id) { const c = (this.s.catalogue ||= { edits: {}, custom: [], removed: [], seq: 1 }); c.removed = c.removed.filter((x) => x !== id); delete c.edits[id]; this.applyCatalogue(); return { ok: true }; },
  catToggle(id, enabled) {
    const c = (this.s.catalogue ||= { edits: {}, custom: [], removed: [], seq: 1 }), custom = c.custom.find((x) => x.id === id);
    if (custom) custom.enabled = !!enabled; else if (TRI.baseGroup(id)) c.edits[id] = { ...(c.edits[id] || {}), enabled: !!enabled }; else return { ok: false, error: 'Unknown nature of call.' };
    this.applyCatalogue(); return { ok: true };
  },
  catImport(data) {
    if (!data || typeof data !== 'object') return { ok: false, error: 'That file is not a catalogue export.' };
    const out = { edits: {}, custom: [], removed: [], seq: 1 };
    for (const [id, e] of Object.entries(data.edits || {})) if (TRI.baseGroup(id) && e && typeof e === 'object') out.edits[id] = { label: clean(e.label, 60) || undefined, code: clean(e.code, 12).toUpperCase() || undefined, desc: clean(e.desc, 200), cat: Math.min(6, Math.max(1, Math.round(Number(e.cat)) || 3)), terms: list(e.terms), alt: list(e.alt), grp: clean(e.grp, 40), enabled: e.enabled !== false };
    for (const x of data.custom || []) { if (!x || !TRI.baseGroup(x.baseId)) continue; out.custom.push({ id: 'custom-' + (out.seq++), baseId: x.baseId, label: clean(x.label, 60) || 'Imported', code: clean(x.code, 12).toUpperCase() || 'X' + out.seq, desc: clean(x.desc, 200), cat: Math.min(6, Math.max(1, Math.round(Number(x.cat)) || 3)), terms: list(x.terms), alt: list(x.alt), grp: clean(x.grp, 40), enabled: x.enabled !== false }); }
    out.removed = (data.removed || []).filter((id) => TRI.baseGroup(id));
    this.s.catalogue = out; this.applyCatalogue(); return { ok: true, custom: out.custom.length, edited: Object.keys(out.edits).length };
  },
  catRestore() { this.s.catalogue = { edits: {}, custom: [], removed: [], seq: 1 }; this.applyCatalogue(); return { ok: true }; },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install };
