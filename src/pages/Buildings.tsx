import { useState, useRef } from 'react';
import CAT from '../shared/catalog.json';
import { act, simNow } from '../store';
import { Icon, Modal, statusLabel, statusText, toast } from '../ui';
import { StatusModal } from '../StatusModal';
import { RenameModal, Confirm, upgradeConfirm, run, spacesOf, usedOf, vname, n } from './Shop';
import { BLD, bldMeta, UPG, VEH, Tile, Badge, Meter, goMap, statusTone } from '../meta';

export default function Buildings({ g }: { g: any }) {
  const now = simNow(g);
  const [sel, setSel] = useState(() => { try { const v = sessionStorage.getItem('vc-sel-bld') || ''; sessionStorage.removeItem('vc-sel-bld'); return v; } catch { return ''; } });
  const [q, setQ] = useState('');
  const [ren, setRen] = useState<any>(null);
  const [rebase, setRebase] = useState<string | null>(null);
  const [res, setRes] = useState<string | null>(null);
  const [buy, setBuy] = useState<any>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const drag = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  /** The vehicles at a station in the player's own order. Anything not yet placed goes at the end. */
  const ordered = (stn: any) => {
    const here = g.resources.filter((r: any) => r.stationId === stn.id), pos = new Map<string, number>((stn.vehicleOrder || []).map((c: string, i: number) => [c, i]));
    return [...here].sort((a: any, b: any) => (pos.has(a.callsign) ? pos.get(a.callsign)! : 1e6) - (pos.has(b.callsign) ? pos.get(b.callsign)! : 1e6));
  };
  const save = (stn: any, order: string[]) => act({ type: 'STATION_VEHICLE_ORDER', stationId: stn.id, order });
  const moveTo = (stn: any, callsign: string, before: string | null) => {
    const cur = ordered(stn).map((r: any) => r.callsign).filter((c: string) => c !== callsign);
    const at = before ? cur.indexOf(before) : cur.length; cur.splice(at < 0 ? cur.length : at, 0, callsign); save(stn, cur);
  };
  const sortBy = (stn: any, how: string) => {
    const L = [...ordered(stn)], rank = (r: any) => (r.status === 'AT POST' ? 0 : 1);
    L.sort((a: any, b: any) => how === 'callsign' ? String(a.callsign).localeCompare(String(b.callsign), undefined, { numeric: true }) : how === 'type' ? String(a.type).localeCompare(String(b.type)) || String(a.callsign).localeCompare(String(b.callsign), undefined, { numeric: true }) : rank(a) - rank(b) || String(a.callsign).localeCompare(String(b.callsign), undefined, { numeric: true }));
    save(stn, L.map((r: any) => r.callsign));
  };
  const dnd = (stn: any, r: any) => ({
    draggable: true,
    onDragStart: (e: any) => { drag.current = r.callsign; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', r.callsign); } catch { /* ignore */ } },
    onDragEnd: () => { drag.current = null; setOver(null); },
    onDragOver: (e: any) => { if (drag.current) { e.preventDefault(); if (over !== r.callsign) setOver(r.callsign); } },
    onDrop: (e: any) => { e.preventDefault(); const d = drag.current; drag.current = null; setOver(null); if (d && d !== r.callsign) moveTo(stn, d, r.callsign); },
  });
  const list = g.stations.filter((s: any) => s.name.toLowerCase().includes(q.toLowerCase()));
  const st = g.stations.find((s: any) => s.id === sel) || null;
  const totalSp = g.stations.reduce((a: number, s: any) => a + spacesOf(s), 0);
  const detail = () => {
    const b: any = CAT.buildings.find((x) => x.code === st.code), m = bldMeta(g, st), veh = ordered(st), sp = spacesOf(st), up = st.upgrades || {};
    const slots = Array.from({ length: sp }, (_, i) => veh[i] || null);
    return (
      <div className={`detail t-${m.tone}`}>
        <div className="hd"><Tile meta={m} size={54} /><div style={{ flex: 1 }}><div className="muted small">{b?.name}</div><h2>{st.name}</h2><div className="muted small" style={{ marginTop: 2 }}>{st.address || 'Address not available yet'}</div></div><Badge tone={veh.length >= sp && sp ? 'red' : m.tone} icon="parking">{veh.length} / {sp}</Badge></div>
        <div className="sub-h row between"><span>Parking ({veh.length} of {sp} used)</span>
          {veh.length > 1 && <span className="sortbar">Drag to re-order · Sort by <button className="vlink" onClick={() => sortBy(st, 'callsign')}>Callsign</button> <button className="vlink" onClick={() => sortBy(st, 'type')}>Type</button> <button className="vlink" onClick={() => sortBy(st, 'status')}>Status</button></span>}</div>
        {sp ? <div className="slots">{slots.map((r: any, i: number) => r ? (
          <button key={r.callsign} {...dnd(st, r)} className={`slot2 full dnd t-${VEH[r.type]?.tone || 'blue'}${over === r.callsign ? ' over' : ''}`} title={`${r.callsign} · ${vname(r.type)} · ${statusLabel(statusText(r, now))}. Drag to move.`} onClick={() => setRes(r.callsign)}>
            <Icon n={VEH[r.type]?.icon || 'truck'} size={18} /><span className="mono">{r.callsign}</span></button>) : <div key={'f' + i} className="slot2" title="Free space. Drop a vehicle here to move it to the end." onDragOver={(e) => { if (drag.current) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); const d = drag.current; drag.current = null; setOver(null); if (d) moveTo(st, d, null); }}><Icon n="plus" size={14} />Free</div>)}</div>
          : <p className="muted small">This building has no vehicle parking.</p>}
        {st.code === 'CUSTODY' && (() => { const tot = st.cellsTotal ?? ((b?.cells || 0) + 5 * (up.cells || 0)), used = st.cellsUsed || 0; return <><div className="sub-h row between"><span>Cells ({used} of {tot} in use)</span></div><Meter wide v={tot ? (used / tot) * 100 : 0} tone={used >= tot ? 'red' : 'blue'} /></>; })()}
        <div className="sub-h">Facilities</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(b?.upgrades || []).map((u: string) => { const d: any = (CAT.buildingUpgrades as any)[u], have = up[u] || 0, max = have >= d.max, um = UPG[u];
            return <button key={u} className={`upbtn t-${um.tone} ${max ? 'owned' : ''}`} disabled={max || g.credits < d.cost} title={d.what}
              onClick={() => setBuy({ title: `Buy ${d.name}`, lines: upgradeConfirm(g, st.name, d.what, d.cost), run: () => run({ type: 'SHOP_UPGRADE_BUILDING', stationId: st.id, upgrade: u }, `${d.name} added.`) })}>
              <Icon n={max ? 'ok' : um.icon} size={14} />{d.name}{d.max > 1 ? ` ${have}/${d.max}` : ''}{!max && <small>{n(d.cost)}</small>}</button>; })}
          {!(b?.upgrades || []).length && <span className="muted small">No upgrades for this building.</span>}
        </div>
        {(up.fuel || up.wash || up.workshop) ? <p className="muted small" style={{ marginTop: 8 }}>Vehicles waiting here are {[up.fuel && 'refuelled', up.wash && 'cleaned', up.workshop && 'repaired'].filter(Boolean).join(', ')} automatically.</p> : null}
        <div className="sub-h">Vehicles based here ({veh.length})</div>
        {veh.length ? <div className="vlist">{veh.map((r: any) => (
          <button key={r.callsign} {...dnd(st, r)} className={'vrow dnd' + (over === r.callsign ? ' over' : '')} style={{ cursor: 'pointer', textAlign: 'left', color: 'inherit', font: 'inherit' }} onClick={() => setRes(r.callsign)}>
            <Tile meta={VEH[r.type] || VEH.DCA} size={34} /><div className="vmain"><b className="mono">{r.callsign}</b> <span className="muted small">{vname(r.type)}</span></div>
            <Badge tone={statusTone(r.status)}>{statusLabel(statusText(r, now))}</Badge></button>))}</div> : <p className="muted small">No vehicles are based here.</p>}
        <div className="acts">
          <button className="btn primary" onClick={() => goMap(act, st.id, st.lat, st.lng)}><Icon n="map" size={14} /> View on map</button>
          <button className="btn" onClick={() => setRen({ kind: 'building', id: st.id, current: st.name })}><Icon n="edit" size={14} /> Rename</button>
          <a className="btn" href="#/shop/vehicles"><Icon n="truck" size={14} /> Buy a vehicle</a>
        </div>
      </div>);
  };
  return (
    <div className="page wide">
      <div className="row between"><div><h1>Buildings</h1><p className="sub">Your stations and bases. Select one to see its parking, facilities and vehicles.</p></div>
        <a className="btn primary" href="#/shop/buildings"><Icon n="plus" size={15} /> Build a building</a></div>
      <div className="kpis">
        <div className="kpi"><Tile meta={{ icon: 'building', tone: 'blue' }} /><div><b>{g.stations.length}</b><small>Buildings</small></div></div>
        <div className="kpi"><Tile meta={{ icon: 'parking', tone: 'indigo' }} /><div><b>{g.resources.length} / {totalSp}</b><small>Parking used</small></div></div>
        <div className="kpi"><Tile meta={{ icon: 'droplet', tone: 'sky' }} /><div><b>{g.stations.filter((s: any) => s.upgrades?.wash).length}</b><small>Wash bays</small></div></div>
        <div className="kpi"><Tile meta={{ icon: 'fuel', tone: 'amber' }} /><div><b>{g.stations.filter((s: any) => s.upgrades?.fuel).length}</b><small>Fuel bunkers</small></div></div>
      </div>
      <div className="tools"><input className="search" placeholder="Search buildings…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="md">
        <div className="md-list">
          {list.map((s: any) => { const m = bldMeta(g, s), used = usedOf(g, s), sp = spacesOf(s), b: any = CAT.buildings.find((x) => x.code === s.code);
            return (
              <button key={s.id} className={`mdc t-${m.tone} ${sel === s.id ? 'on' : ''}`} onClick={() => setSel(s.id)}>
                <Tile meta={m} size={42} />
                <div className="mdm"><b>{s.name}</b><div className="sub2">{b?.name}</div>
                  {sp > 0 && <div className="pips" style={{ marginTop: 5 }}>{Array.from({ length: sp }, (_, i) => <i key={i} className={i < used ? 'f' : ''} />)}</div>}</div>
                <Badge tone={sp && used >= sp ? 'red' : m.tone}>{sp ? `${used}/${sp}` : 'No parking'}</Badge>
              </button>); })}
          {!list.length && <p className="empty">No buildings match.</p>}
        </div>
        {!st ? <div className="empty-d"><div><Icon n="building" size={34} /><p>Select a building to see its parking, facilities and vehicles.</p></div></div> : detail()}
      </div>
      {res && (() => { const r = g.resources.find((x: any) => x.callsign === res); if (!r) return null; return (
        <Modal title={r.callsign} sub={`${vname(r.type)} · ${statusLabel(statusText(r, now))}`} icon="truck" onClose={() => setRes(null)}
          footer={<><button className="btn" onClick={() => setRes(null)}>Close</button><button className="btn" onClick={() => { setRes(null); setMenu(r.callsign); }}><Icon n="truck" size={14} /> Change status</button><button className="btn primary" onClick={() => { setRes(null); setRen({ kind: 'vehicle', id: r.callsign, current: r.callsign }); }}><Icon n="edit" size={14} /> Rename</button><button className="btn" onClick={() => { setRes(null); setRebase(r.callsign); }}><Icon n="building" size={14} /> Change base</button></>}>
          <p className="muted small">Based at {r.station}. Rename changes the callsign everywhere it appears.</p>
        </Modal>); })()}
      {rebase && (() => { const r = g.resources.find((x: any) => x.callsign === rebase); if (!r) return null; const v: any = CAT.vehicles.find((x: any) => x.code === r.type);
        return (<Modal title={`Change base for ${r.callsign}`} sub="The vehicle keeps its status and position. It is not sent to the new base." icon="building" onClose={() => setRebase(null)} footer={<button className="btn" onClick={() => setRebase(null)}>Cancel</button>}>
          <div className="postlist">{g.stations.filter((s: any) => s.id !== r.stationId).map((s: any) => { const okType = !v?.at || v.at.includes(s.code), free = spacesOf(s) - usedOf(g, s), can = okType && free > 0;
            return <button key={s.id} className="postrow" disabled={!can} title={!okType ? 'This vehicle cannot be based at this type of building.' : free <= 0 ? 'No free parking spaces.' : ''}
              onClick={async () => { const x = await act({ type: 'RESOURCE_REBASE', callsign: r.callsign, stationId: s.id }); if (x.ok) { toast('ok', `${r.callsign} is now based at ${s.name}.`); setRebase(null); } else toast('error', x.error || 'Could not change base.'); }}>
              <span><b>{s.name}</b></span><span className="mono small">{!okType ? 'Not allowed' : free > 0 ? `${free} free` : 'Full'}</span></button>; })}
            {g.stations.length < 2 && <p className="empty">You need another building to move this vehicle to.</p>}</div>
        </Modal>); })()}
      {ren && <RenameModal {...ren} onClose={() => setRen(null)} />}
      {buy && <Confirm title={buy.title} lines={buy.lines} onYes={buy.run} onClose={() => setBuy(null)} />}
      {menu && <StatusModal g={g} callsign={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}
