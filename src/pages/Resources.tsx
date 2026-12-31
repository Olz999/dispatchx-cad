import { useState } from 'react';
import { act, simNow, useTicker, mmss } from '../store';
import { ResizeTable, ColumnPicker, useCols } from '../ResizeTable';
import { canDrag, statusClass, statusText, statusLabel, openIncident } from '../ui';
import { StatusModal } from '../StatusModal';
import CAT from '../shared/catalog.json';
import SVC from '../shared/services.json';
import { useResourceServices, ResourceServiceToggle } from '../serviceView';

const COLS = [
  { key: 'callsign', label: 'Callsign', width: 90 }, { key: 'type', label: 'Type', width: 230, min: 90 }, { key: 'station', label: 'Station', width: 220 },
  { key: 'location', label: 'Location', width: 240 }, { key: 'status', label: 'Status', width: 170 }, { key: 'incident', label: 'Incident', width: 170 },
  { key: 'crew', label: 'Crew', width: 70, min: 40 },
];
// Stack order: emergencies first, then free vehicles, then the job lifecycle in order, then posts, with out-of-service at the bottom.
const RANK: Record<string, number> = {
  'CREW EMERGENCY': 0, 'AVAILABLE': 1, 'CLEAR': 1, 'ALLOCATED': 2, 'MOBILE': 3, 'AT SCENE': 4, 'TRANSPORTING': 5, 'AT HOSPITAL': 6, 'HANDOVER': 7, 'AT CUSTODY': 6, 'BOOKING IN': 7,
  'TO POST': 8, 'AT POST': 9, 'MEAL BREAK': 9.5, 'END OF SHIFT': 10, 'OOS AVAILABLE': 11, 'OOS UNAVAILABLE': 12,
};
const TYPE = { DCA: 'Double crewed ambulance (DCA)', SRV: 'Single response vehicle (SRV)', OTL: 'Operational team leader (OTL)' } as any;
(CAT.vehicles as any[]).filter((x) => x.service === 'fire' || x.service === 'police').forEach((x) => { TYPE[x.code] = `${x.name} (${x.code})`; });
const STATUSES = ['AVAILABLE', 'TO POST', 'AT POST', 'ALLOCATED', 'MOBILE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL', 'HANDOVER', 'AT CUSTODY', 'BOOKING IN', 'CLEAR', 'MEAL BREAK', 'OOS AVAILABLE', 'OOS UNAVAILABLE', 'END OF SHIFT', 'CREW EMERGENCY'];

const etaText = (r: any, now: number) => r.status === 'ALLOCATED' ? 'Turning out…' : ['AT SCENE', 'AT HOSPITAL', 'HANDOVER', 'BOOKING IN'].includes(r.status) && r.dwellUntil > now ? `Time remaining ${mmss((r.dwellUntil - now) / 1000)}` : r.etaAt > 0 && ['MOBILE', 'TRANSPORTING', 'TO POST'].includes(r.status) ? `ETA ${mmss((r.etaAt - now) / 1000)}` : '';

export default function Resources({ g }: { g: any }) {
  useTicker();
  const [q, setQ] = useState('');
  const [shownSv] = useResourceServices(g);
  const [status, setStatus] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const now = simNow(g);
  const { visible } = useCols('resources', COLS);
  const v = (k: string) => visible.some((c) => c.key === k);
  const rv = { sort: 'status', group: 'none', typeLabel: 'full', hideOffDuty: false, ...(g.settings.resView || {}) };
  const gk = (r: any) => rv.group === 'status' ? r.status : rv.group === 'type' ? (TYPE[r.type] || r.type) : rv.group === 'station' ? r.station : '';
  const cmp = (a: any, b: any) => (rv.sort === 'callsign' ? 0 : rv.sort === 'type' ? String(a.type).localeCompare(b.type) : (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9)) || a.callsign.localeCompare(b.callsign, undefined, { numeric: true });
  const rows = [...g.resources].filter((r: any) => !(rv.hideOffDuty && r.status === 'END OF SHIFT')).sort((a: any, b: any) => (rv.group === 'none' ? 0 : gk(a).localeCompare(gk(b))) || cmp(a, b)).filter((r: any) => (!status || r.status === status) && (r.callsign + r.station + r.type + r.locationText).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page">
      <h1>Resources</h1>
      <p className="sub">Monitor and manage available resources by service. Right-click a resource to change its status.</p>
      <div className="row" style={{ marginBottom: 14 }}>
        <input className="search rs" style={{ marginBottom: 0 }} placeholder="Search callsign, type, station or location…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="filter" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <ResourceServiceToggle g={g} />
        <ColumnPicker id="resources" cols={COLS} />
      </div>
      {SVC.order.filter((sv) => shownSv.includes(sv)).map((sv) => { const svRows = rows.filter((r: any) => (r.service || 'ambulance') === sv); return (
      <div className="group" key={sv}>
        <h3><span><i className="sd resource" /> {(SVC.services as any)[sv].name}</span><span className="count">{svRows.length}</span></h3>
        <ResizeTable id="resources" cols={COLS}>
          <tbody>
            {svRows.map((r: any, i: number) => {
              const header = rv.group !== 'none' && (i === 0 || gk(svRows[i - 1]) !== gk(r));
              const inc = g.incidents.find((i: any) => i.id === r.incidentId);
              return (<>
                {header && <tr key={'g' + gk(r)} className="grp-row"><td colSpan={visible.length || 1}><b>{gk(r)}</b> <span className="muted small">{svRows.filter((x: any) => gk(x) === gk(r)).length}</span></td></tr>}
                <tr key={r.callsign} className={statusClass(r, inc) + (canDrag(r.status) ? ' dragrow' : '')} style={inc && r.status === 'ALLOCATED' ? ({ '--pc': `var(--c${inc.category})` } as any) : undefined} onDoubleClick={() => { if (r.incidentId) openIncident(r.incidentId); }} draggable={canDrag(r.status)} title={canDrag(r.status) ? 'Drag onto an incident to allocate · right-click to change status' : 'Right-click to change status'} onContextMenu={(e) => { e.preventDefault(); setMenu(r.callsign); }}
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', 'dispatchx-res:' + r.callsign); e.dataTransfer.effectAllowed = 'move'; }}>
                  {v('callsign') && <td className="mono" title={r.callsign}>{r.callsign}</td>}
                  {v('type') && <td title={TYPE[r.type]}><span className="tag">{rv.typeLabel === 'code' ? r.type : TYPE[r.type]}</span></td>}
                  {v('station') && <td title={r.station}>{r.station}</td>}
                  {v('location') && <td title={r.locationText}>{r.locationText || '–'}</td>}
                  {v('status') && <td title={statusText(r, now) + (etaText(r, now) ? '. ' + etaText(r, now) : '')}><span className={'tag' + (r.oosReason ? '' : ' nowrap')} style={r.oosReason ? { whiteSpace: 'normal', lineHeight: 1.25, display: 'inline-block' } : undefined}>{r.oosReason && (r.status === 'OOS AVAILABLE' || r.status === 'OOS UNAVAILABLE') ? `${statusLabel(r.status)} - ${r.oosReason}` : statusText(r, now)}</span></td>}
                  {v('incident') && <td className="mono" title={r.incidentId || ''}>{r.incidentId || '–'}</td>}
                  {v('crew') && <td title={`${r.crew} crew`}>{r.crew}</td>}
                </tr></>
              );
            })}
          </tbody>
        </ResizeTable>
      </div>
      ); })}
      {menu && <StatusModal g={g} callsign={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}
