import { catName } from '../themes';
import { useState } from 'react';
import { simNow, useTicker, STACKS, mmss, hhmmss, fmtClock } from '../store';
import { ResizeTable, ColumnPicker, useCols } from '../ResizeTable';
import { act, setOpt, useOpt } from '../store';
import { requestAllocate, openIncident } from '../ui';
import { useService, svcOf } from '../serviceView';

const svcName = (s: string) => s === 'fire' ? 'Fire' : s === 'police' ? 'Police' : 'Ambulance';
const readDrop = (e: React.DragEvent) => { const t = e.dataTransfer.getData('text/plain'); return t.startsWith('dispatchx-res:') ? t.slice(14) : ''; };

function Target({ inc, now, targets }: any) {
  if (inc.status === 'CLEARED' && !inc.firstArrivalAt) return <span className="muted">Cancelled</span>;
  if (inc.firstArrivalAt) return <span>{mmss(inc.responseSec)} {inc.targetMet ? '✓' : '✗'}</span>;
  const left = (inc.targetSec ?? targets[inc.category]) - (now - inc.createdAt) / 1000;
  const long = Math.abs(left) >= 7200;   // Response24 and booked appointments run to hours, so show them as hours and minutes
  return <span className={left < 0 ? 'late' : ''}>{long ? `${left < 0 ? '-' : ''}${Math.floor(Math.abs(left) / 3600)}h ${String(Math.floor((Math.abs(left) % 3600) / 60)).padStart(2, '0')}m` : mmss(left)}</span>;
}

const COLS = [
  { key: 'incident', label: 'Incident', width: 110, min: 60 }, { key: 'category', label: 'Category', width: 180, min: 70 }, { key: 'ctype', label: 'Call Type', width: 190, min: 80 }, { key: 'location', label: 'Location', width: 340, min: 100 },
  { key: 'services', label: 'Services', width: 120, min: 70 }, { key: 'status', label: 'Status', width: 130, min: 70 }, { key: 'callsign', label: 'Callsign', width: 130, min: 60 }, { key: 'time', label: 'Time', width: 90, min: 60 }, { key: 'elapsed', label: 'Elapsed', width: 100, min: 70 },
];

function StackTable({ g, stack, rows, now, onSelect, onDropRes }: any) {
  const [over, setOver] = useState('');
  const { visible } = useCols('stacks', COLS);
  const v = (k: string) => visible.some((c) => c.key === k);
  return (
    <div className="group">
      <h3><span><i className={`sd ${stack.key}`} /> {stack.label}</span><span className="count">{rows.filter((x: any) => !x.pending).length}{rows.some((x: any) => x.pending) && <span className="muted" title="Timed jobs that are not due yet. They are not counted as unallocated."> + {rows.filter((x: any) => x.pending).length} booked</span>}</span></h3>
      <ResizeTable id="stacks" cols={COLS}>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={visible.length} className="empty">{stack.empty}</td></tr>}
          {rows.map((i: any) => {
            const rs = g.resources.filter((r: any) => r.incidentId === i.id);
            const ctype = i.details?.callType || i.complaint;
            const dueIn = i.pending && i.dueAt ? Math.max(0, i.dueAt - now) / 1000 : 0, dueTxt = `${Math.floor(dueIn / 3600)}h ${String(Math.floor((dueIn % 3600) / 60)).padStart(2, '0')}m`;
            const status = i.pending ? `Due in ${dueTxt}` : i.status === 'CLEARED' ? (i.outcome === 'community' ? 'Closed · Community pathway' : 'Closed') : i.status === 'ON SCENE' && i.decision === 'pending' ? 'ON SCENE · DECISION' : i.status;
            return (
              <tr key={i.id} className={`${i.status === 'CLEARED' ? 'closed' : 'cat-' + i.category}${i.pending ? ' notdue' : ''} clickable ${over === i.id ? 'dropover' : ''}`} onClick={() => onSelect(i.id)}
                onDragOver={(e) => { if (i.status !== 'CLEARED' && e.dataTransfer.types.includes('text/plain')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(i.id); } }}
                onDragLeave={() => setOver((o: string) => (o === i.id ? '' : o))}
                onDrop={(e) => { e.preventDefault(); setOver(''); const cs = readDrop(e); if (cs) onDropRes(cs, i.id); }}>
                {v('incident') && <td className="mono" title={i.id}>{i.id}{i.linkedId && <div><span className="tag linked" style={{ marginLeft: 0 }} title={`Linked to ${(i.linkedIds && i.linkedIds.length ? i.linkedIds : [i.linkedId]).join(', ')}`}>Linked</span></div>}</td>}
                {v('category') && <td title={`${catName(i.category)}${i.personsReported ? ', persons reported' : ''}`}><span className="tag">{catName(i.category)}</span>{i.personsReported && <span className="tag" style={{ marginLeft: 4 }} title="Persons reported">PERSONS</span>}</td>}
                {v('ctype') && <td title={ctype}>{ctype}</td>}
                {v('location') && <td title={i.location}>{i.location}</td>}
                {v('services') && <td title={svcName(svcOf(i))}><span className="tag">{svcName(svcOf(i))}</span></td>}
                {v('status') && <td title={i.pending ? (i.slotStart ? `Booked appointment. It counts as unallocated from 30 minutes before the slot (${fmtClock(i.slotStart)}).` : 'Response24. It counts as unallocated from 2 hours before its deadline.') : rs.length ? `${status}. Vehicles: ` + rs.map((r: any) => r.callsign).join(', ') : `${status}. No vehicles allocated`}>{status}</td>}
                {v('callsign') && <td className="mono" title={rs.length ? 'Vehicles allocated: ' + rs.map((r: any) => r.callsign).join(', ') : 'No vehicles allocated'}>{rs.length ? rs.map((r: any) => r.callsign).join(', ') : <span className="muted">None</span>}</td>}
                {v('time') && <td className="mono" title="Time the call was answered">{fmtClock(i.callAt ?? i.createdAt)}</td>}
                {v('elapsed') && <td className="mono" title="Time since the incident was created">{hhmmss((i.closedAt || now) - i.createdAt)}</td>}
              </tr>
            );
          })}
        </tbody>
      </ResizeTable>
    </div>
  );
}

// ---- Which stacks the player wants to see. Saved with the player's settings, so every window agrees. ----
const SORTS: [string, string][] = [['cat', 'Category, then oldest'], ['oldest', 'Oldest first'], ['newest', 'Newest first'], ['elapsed', 'Longest running'], ['location', 'Location A–Z']];
const sorter = (sort: string, now: number) => (a: any, b: any) => sort === 'oldest' ? a.createdAt - b.createdAt : sort === 'newest' ? b.createdAt - a.createdAt : sort === 'elapsed' ? ((b.closedAt || now) - b.createdAt) - ((a.closedAt || now) - a.createdAt) : sort === 'location' ? String(a.location).localeCompare(String(b.location)) : a.category - b.category || a.createdAt - b.createdAt;
// Police have one extra stack, for vehicles at a Custody Suite. It is kept here so ambulance and fire players never see it.
const CUSTODY_STACK = { key: 'custody', label: 'At custody', statuses: ['AT CUSTODY'], empty: 'No vehicles are at a Custody Suite' };
const allOn = () => Object.fromEntries([...STACKS, CUSTODY_STACK].map((s) => [s.key, true]));
type View = { shown: Record<string, boolean>; sort: string; hideEmpty: boolean };
const readView = (g: any): View => { const v = g.settings?.stacksView || {}; return { shown: { ...allOn(), ...(v.shown || {}) }, sort: v.sort || 'cat', hideEmpty: !!v.hideEmpty }; };
const saveView = (v: View) => { setOpt('stacksView', v); act({ type: 'SETTINGS_SET', patch: { stacksView: v } }); };

export default function Stacks({ g, route }: { g: any; route: string }) {
  useTicker();
  const [q, setQ] = useState('');
  const only = route.split('/')[2];
  const [sv] = useService(g);
  const mine = g.incidents.filter((i: any) => svcOf(i) === sv);
  const now = simNow(g);
  const ord: string[] | null = g.settings?.stackOrder || null;
  const STK0 = ord ? [...STACKS].sort((a, b) => (ord.indexOf(a.key) + 99) % 99 - (ord.indexOf(b.key) + 99) % 99) : STACKS;
  const STK = sv === 'ambulance' ? STK0 : sv === 'police' ? STK0.filter((x) => x.key !== 'hospital').flatMap((x) => x.key === 'conveying' ? [{ ...x, label: 'Transporting', empty: 'No prisoners are being transported' }, CUSTODY_STACK] : [x]) : STK0.filter((x) => x.key !== 'conveying' && x.key !== 'hospital');   // fire crews do not convey; police convey to custody
  const view: View = useOpt('stacksView', readView(g));
  const patch = (p: Partial<View>) => saveView({ ...view, ...p });
  const shownKeys = STK.filter((s) => view.shown[s.key]).map((s) => s.key);
  const allShown = shownKeys.length === STK.length;
  const toggle = (k: string) => { if (view.shown[k] && shownKeys.length === 1) return; patch({ shown: { ...view.shown, [k]: !view.shown[k] } }); };
  const match = (i: any) => (i.id + i.location + i.complaint + (i.details?.callType || '')).toLowerCase().includes(q.toLowerCase());
  // Persons Reported moves a fire call to the top of its grade. Police grades are numbered in priority order, so they sort as they are.
  const rowsFor = (s: any) => mine.filter((i: any) => s.statuses.includes(i.status) && match(i)).sort((a: any, b: any) => (a.pending ? 1 : 0) - (b.pending ? 1 : 0) || (a.pending && b.pending ? (a.dueAt || 0) - (b.dueAt || 0) : 0) || (view.sort === 'cat' ? a.category - b.category || (b.personsReported ? 1 : 0) - (a.personsReported ? 1 : 0) || a.createdAt - b.createdAt : sorter(view.sort, now)(a, b)));
  // A window opened for one stack (#/stacks/unallocated) always shows just that stack.
  const stacks = (only ? STK.filter((s) => s.key === only) : STK.filter((s) => view.shown[s.key])).map((s) => ({ s, rows: rowsFor(s) })).filter(({ rows }) => only || !view.hideEmpty || rows.length > 0);
  return (
    <div className="page stacks">
      <div className="stacks-main">
        <div>
          <h1>Call Stacks</h1><p className="sub">Monitor incidents and allocate {sv === 'fire' ? 'fire appliances' : sv === 'police' ? 'police vehicles' : 'ambulances'}. Open an incident to manage it, or drag a vehicle onto one. Click the stack buttons to show or hide any combination of stacks. Your choice is saved.</p>
          {only ? <div className="seg wrapseg"><a href="#/stacks">← Back to all stacks</a><a className="on">{STK.find((s) => s.key === only)?.label}</a></div> : (
            <div className="seg wrapseg" role="group" aria-label="Stacks to show">
              <button className={allShown ? 'on' : ''} onClick={() => patch({ shown: allOn() })} title="Show every stack">All</button>
              {STK.map((s) => {
                const n = mine.filter((i: any) => s.statuses.includes(i.status) && !i.pending).length;
                return <button key={s.key} className={view.shown[s.key] ? 'on' : ''} aria-pressed={!!view.shown[s.key]} title={view.shown[s.key] ? `Click to hide ${s.label}` : `Click to show ${s.label}`} onClick={() => toggle(s.key)}>{s.label} <span className="count-chip">{n}</span></button>;
              })}
            </div>)}
        </div>
        <div className="row" style={{ gap: 10, marginBottom: 14 }}>
          <input className="search" style={{ marginBottom: 0 }} aria-label="Search incidents" placeholder="Search incident ID, call type, complaint or address…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="filter" aria-label="Sort incidents" value={view.sort} onChange={(e) => patch({ sort: e.target.value })}>{SORTS.map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}</select>
          {!only && <label className="check" style={{ margin: 0, whiteSpace: 'nowrap' }}><input type="checkbox" checked={view.hideEmpty} onChange={(e) => patch({ hideEmpty: e.target.checked })} /> Hide empty</label>}
          <ColumnPicker id="stacks" cols={COLS} />
        </div>
        {stacks.length === 0 && <div className="card" style={{ textAlign: 'center' }}>No stacks match this view. Turn a stack back on above.</div>}
        {stacks.map(({ s, rows }) => <StackTable key={s.key} g={g} stack={s} now={now} onSelect={openIncident} onDropRes={requestAllocate} rows={rows} />)}
      </div>
    </div>
  );
}
