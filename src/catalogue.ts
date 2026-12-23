import BANK from './shared/triage-bank.json';
import { getState } from './store';

export const BASE: any[] = (BANK as any).groups;
export const baseGroup = (id: string) => BASE.find((g) => g.id === id);

/** The catalogue as the game sees it: built-in entries with the player's edits, removals and custom entries applied. */
export function mergedGroups(cat: any): any[] {
  cat = cat || {}; const edits = cat.edits || {}, removed = new Set(cat.removed || []);
  const mix = (b: any, e: any) => ({ ...b, label: e.label || b.label, code: e.code || b.code, desc: e.desc != null ? e.desc : b.desc, cat: e.cat || b.cat, terms: e.terms || [], alt: e.alt || [], grp: e.grp || '', enabled: e.enabled !== false });
  const out = BASE.filter((b) => !removed.has(b.id)).map((b) => (edits[b.id] ? mix(b, edits[b.id]) : { ...b, terms: [], alt: [], grp: '', enabled: true }));
  for (const c of cat.custom || []) { const b = baseGroup(c.baseId); if (b) out.push({ ...mix(b, c), id: c.id, custom: true, baseId: c.baseId }); }
  return out;
}
/** Find an entry by id for the triage screens, even one that has since been removed from the catalogue. */
export function findGroup(id: string) {
  const cat = (getState() as any)?.catalogue;
  return (cat?.custom || []).find((g: any) => g.id === id) ? mergedGroups(cat).find((g) => g.id === id) : baseGroup(id);
}
export const groupName = (g: any) => (g.grp || String(g.label).split(' - ')[0]);
