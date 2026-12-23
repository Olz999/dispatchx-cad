import { useEffect, useRef, useState } from 'react';
import { act, useGame, setOpt, useOpt } from './store';

export type Col = { key: string; label: string; width: number; min?: number };
const MIN = 50;
const minOf = (c: Col) => c.min ?? MIN;

/** Saved layout for one page: widths by column key, and which columns are hidden. Kept in the player's settings, so every window shares it. */
export function useCols(id: string, cols: Col[]) {
  const g = useGame();
  const saved = useOpt<any>('cols:' + id, g?.settings?.cols?.[id] || {});
  const hide: string[] = Array.isArray(saved.hide) ? saved.hide : [];
  const widths: Record<string, number> = saved.w || {};
  const visible = cols.filter((c) => !hide.includes(c.key));
  const save = (patch: { w?: Record<string, number>; hide?: string[] }) => { const n = { w: widths, hide, ...patch }; setOpt('cols:' + id, n); act({ type: 'SETTINGS_SET', patch: { cols: { [id]: n } } }); };
  return { visible, hide, widths, save, reset: () => { setOpt('cols:' + id, {}); act({ type: 'SETTINGS_SET', patch: { cols: { [id]: null } } }); } };
}

/** A table whose columns can be dragged (or moved with the arrow keys) wider or narrower from the header. */
export function ResizeTable({ id, cols, children, className = '' }: { id: string; cols: Col[]; children: React.ReactNode; className?: string }) {
  const { visible, widths, save, hide } = useCols(id, cols);
  const [live, setLive] = useState<Record<string, number> | null>(null);   // widths while dragging
  const drag = useRef<{ key: string; x: number; w: number; min: number } | null>(null);
  const cur = (c: Col) => Math.max(minOf(c), Math.round(live?.[c.key] ?? widths[c.key] ?? c.width));
  const commit = (key: string, w: number) => save({ w: { ...widths, [key]: w } });
  useEffect(() => { setLive(null); }, [JSON.stringify(widths)]);

  const start = (e: React.MouseEvent, c: Col) => {
    e.preventDefault(); e.stopPropagation();
    drag.current = { key: c.key, x: e.clientX, w: cur(c), min: minOf(c) };
    let last = cur(c);
    const move = (ev: MouseEvent) => { const d = drag.current; if (!d) return; last = Math.max(d.min, Math.round(d.w + ev.clientX - d.x)); setLive((l) => ({ ...(l || {}), [d.key]: last })); };
    const up = () => { const d = drag.current; drag.current = null; window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); document.body.classList.remove('colresizing'); if (d) commit(d.key, last); };
    document.body.classList.add('colresizing');
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  const resetOne = (c: Col) => { const w = { ...widths }; delete w[c.key]; save({ w }); };
  const key = (e: React.KeyboardEvent, c: Col) => {
    const step = e.shiftKey ? 40 : 10;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const w = Math.max(minOf(c), cur(c) + (e.key === 'ArrowRight' ? step : -step)); setLive((l) => ({ ...(l || {}), [c.key]: w })); commit(c.key, w); }
    else if (e.key === 'Home' || e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); resetOne(c); }
  };
  const total = visible.reduce((a, c) => a + cur(c), 0);
  return (
    <div className="rt-wrap">
      <table className={`tbl rt ${className}`} style={{ width: total, minWidth: '100%' }} data-hidden={hide.length || undefined}>
        <colgroup>{visible.map((c) => <col key={c.key} style={{ width: cur(c) }} />)}</colgroup>
        <thead><tr>{visible.map((c) => (
          <th key={c.key} title={c.label}><span>{c.label}</span>
            <i className="rh" role="separator" aria-orientation="vertical" tabIndex={0} aria-label={`Resize ${c.label} column. Width ${cur(c)} pixels. Left and right arrows change it, Home resets it.`} aria-valuenow={cur(c)} aria-valuemin={minOf(c)}
              onMouseDown={(e) => start(e, c)} onDoubleClick={() => resetOne(c)} onKeyDown={(e) => key(e, c)} title="Drag to resize · arrow keys to nudge · double-click or Home to reset" />
          </th>
        ))}</tr></thead>
        {children}
      </table>
    </div>
  );
}

/** Lets the player hide columns they don't need and put every column back to its default width. */
export function ColumnPicker({ id, cols }: { id: string; cols: Col[] }) {
  const { hide, save, reset, widths } = useCols(id, cols);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; window.addEventListener('mousedown', f); window.addEventListener('keydown', k); return () => { window.removeEventListener('mousedown', f); window.removeEventListener('keydown', k); }; }, [open]);
  const resized = Object.keys(widths).length > 0;
  return (
    <div className="colpick" ref={ref}>
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>Columns{hide.length ? ` (${cols.length - hide.length}/${cols.length})` : ''}</button>
      {open && <div className="colpop" role="dialog" aria-label="Choose columns">
        {cols.map((c) => <label key={c.key}><input type="checkbox" checked={!hide.includes(c.key)} disabled={!hide.includes(c.key) && cols.length - hide.length <= 1}
          onChange={(e) => save({ hide: e.target.checked ? hide.filter((k) => k !== c.key) : [...hide, c.key] })} /> {c.label}</label>)}
        <div className="sep" />
        <button className="vlink" disabled={!resized && !hide.length} onClick={() => { reset(); }}>Reset widths and columns</button>
      </div>}
    </div>
  );
}
