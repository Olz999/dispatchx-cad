import { useState } from 'react';
import CAT from '../shared/catalog.json';
import { act, simNow, mmss } from '../store';
import { Icon, statusLabel, statusText } from '../ui';
import { CAP_LABEL } from '../TransportFlow';
import { StatusModal } from '../StatusModal';
import { RenameModal, n } from './Shop';
import { hospMeta, HTYPE, CAPM, LEVEL, DEPT, Tile, Badge, Meter, goMap, statusTone } from '../meta';

const miles = (a: number, b: number, c: number, d: number) => { const R = 6371000, r = Math.PI / 180, dl = (c - a) * r, dg = (d - b) * r; const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dg / 2) ** 2; return (2 * R * Math.asin(Math.sqrt(x))) / 1609.34; };
const WAIT: Record<string, string> = { Normal: '1 to 3 min', Busy: '4 to 9 min', 'Under pressure': '10 to 22 min', Critical: '22 to 45 min' };

export default function Hospitals({ g }: { g: any }) {
  const now = simNow(g);
  const [sel, setSel] = useState<string>('');
  const [q, setQ] = useState('');
  const [f, setF] = useState('all');
  const [ren, setRen] = useState<any>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const stats = (h: any) => {
    const at = g.resources.filter((r: any) => (r.status === 'AT HOSPITAL' || r.status === 'HANDOVER') && r.hospitalName === h.name);
    const inbound = g.resources.filter((r: any) => r.status === 'TRANSPORTING' && g.incidents.find((i: any) => i.id === r.incidentId)?.hospitalId === h.id);
    return { at, inbound, lvl: h.diverted ? 'Critical' : h.level || 'Normal' };
  };
  const list = [...g.hospitals].filter((h: any) => h.name.toLowerCase().includes(q.toLowerCase()) && (f === 'all' || (f === 'yours' && h.player) || (f === 'busy' && (h.diverted || ['Busy', 'Under pressure', 'Critical'].includes(h.level))) || (f === 'divert' && h.diverted)))
    .sort((a: any, b: any) => (b.diverted ? 1 : 0) - (a.diverted ? 1 : 0) || b.load - a.load);
  const h = g.hospitals.find((x: any) => x.id === sel) || null;
  const counts = { busy: g.hospitals.filter((x: any) => x.diverted || ['Busy', 'Under pressure', 'Critical'].includes(x.level)).length, divert: g.hospitals.filter((x: any) => x.diverted).length };
  const d = h && stats(h);
  const t: any = h && h.player ? CAT.hospitalTypes.find((x) => x.code === h.type) : null;
  return (
    <div className="page wide">
      <div className="row between"><div><h1>Hospitals</h1><p className="sub">Live pressure at every hospital your crews can take patients to. Select one for details.</p></div>
        <a className="btn primary" href="#/shop/hospitals"><Icon n="plus" size={15} /> Build a hospital</a></div>
      <div className="kpis">
        <div className="kpi"><Tile meta={{ icon: 'hospital', tone: 'blue' }} /><div><b>{g.hospitals.length}</b><small>Hospitals</small></div></div>
        <div className="kpi"><Tile meta={{ icon: 'truck', tone: 'green' }} /><div><b>{g.hospitals.reduce((a: number, x: any) => a + stats(x).at.length, 0)}</b><small>Vehicles at hospital</small></div></div>
        <div className="kpi"><Tile meta={{ icon: 'gauge', tone: 'amber' }} /><div><b>{counts.busy}</b><small>Busy or worse</small></div></div>
        <div className="kpi"><Tile meta={{ icon: 'warn', tone: 'red' }} /><div><b>{counts.divert}</b><small>On divert</small></div></div>
      </div>
      <div className="tools">
        <input className="search" placeholder="Search hospitals…" value={q} onChange={(e) => setQ(e.target.value)} />
        {([['all', 'All'], ['yours', 'Yours'], ['busy', 'Busy or worse'], ['divert', 'On divert']] as const).map(([k, l]) => <button key={k} className={'chipf ' + (f === k ? 'on' : '')} onClick={() => setF(k)}>{l}</button>)}
      </div>
      <div className="md">
        <div className="md-list">
          {list.map((x: any) => { const s = stats(x), tone = LEVEL[s.lvl] || 'green', meta = hospMeta(g, x, x.player ? HTYPE[x.type] : { icon: 'hospital', tone: 'slate' });
            return (
              <button key={x.id} className={`mdc t-${tone} ${sel === x.id ? 'on' : ''}`} onClick={() => setSel(x.id)}>
                <Tile meta={{ ...meta, tone }} size={42} />
                <div className="mdm"><b>{x.name}</b>
                  <div className="sub2">{x.player ? 'Your hospital' : 'NHS hospital'} · {s.at.length} here · {s.inbound.length} inbound</div>
                  <Meter v={Math.round(x.load * 100)} tone={tone} /></div>
                <Badge tone={tone}>{x.diverted ? 'On divert' : s.lvl}</Badge>
              </button>); })}
          {!list.length && <p className="empty">No hospitals match.</p>}
        </div>
        {!h ? <div className="empty-d"><div><Icon n="hospital" size={34} /><p>Select a hospital to see its pressure, what it can treat and who is there.</p></div></div> : (
          <div className={`detail t-${LEVEL[d.lvl] || 'green'}`}>
            <div className="hd"><Tile meta={{ ...hospMeta(g, h, h.player ? HTYPE[h.type] : { icon: 'hospital', tone: 'slate' }), tone: LEVEL[d.lvl] || 'green' }} size={54} />
              <div style={{ flex: 1 }}><div className="muted small">{h.player ? `${t?.name || 'Your hospital'}` : 'NHS hospital'}</div><h2>{h.name}</h2></div>
              <Badge tone={LEVEL[d.lvl] || 'green'}>{h.diverted ? 'On divert' : d.lvl}</Badge></div>
            <div className="gauge"><div className="row between small"><b>Pressure</b><span className="muted">Expected wait at the door: {h.diverted ? 'not accepting patients' : WAIT[d.lvl]}</span></div>
              <Meter wide v={Math.round(h.load * 100)} tone={LEVEL[d.lvl] || 'green'} />
              <div className="scale"><span>Normal</span><span>Busy</span><span>Under pressure</span><span>Critical</span></div></div>
            <div className="sub-h">Can treat</div>
            <div className="row2" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{h.caps.map((c: string) => <Badge key={c} tone={CAPM[c]?.tone} icon={CAPM[c]?.icon}>{CAP_LABEL[c] || c}</Badge>)}</div>
            {h.player && t && <><div className="sub-h">Departments ({h.depts.length} of {t.depts.length})</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{t.depts.map((x: string) => <Badge key={x} tone={h.depts.includes(x) ? DEPT[x].tone : 'slate'} icon={h.depts.includes(x) ? 'ok' : DEPT[x].icon}>{(CAT.departments as any)[x].name}{h.depts.includes(x) ? '' : ' (not built)'}</Badge>)}</div></>}
            <div className="sub-h">At the hospital now ({d.at.length})</div>
            {d.at.length ? <div className="vlist">{d.at.map((r: any) => (
              <button key={r.callsign} className="vrow" style={{ cursor: 'pointer', textAlign: 'left', color: 'inherit', font: 'inherit' }} onClick={() => setMenu(r.callsign)}>
                <Icon n="truck" size={16} /><div className="vmain"><b className="mono">{r.callsign}</b> <span className="muted small">{r.incidentId || ''}</span></div>
                <Badge tone={statusTone(r.status)}>{statusLabel(statusText(r, now))}</Badge><span className="mono muted small">{r.dwellUntil > now ? mmss((r.dwellUntil - now) / 1000) : ''}</span></button>))}</div>
              : <p className="muted small">No vehicles here right now.</p>}
            <div className="sub-h">On the way ({d.inbound.length})</div>
            {d.inbound.length ? <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{d.inbound.map((r: any) => <Badge key={r.callsign} tone="blue" icon="truck">{r.callsign}</Badge>)}</div> : <p className="muted small">None.</p>}
            <div className="sub-h">Location</div>
            <div className="kv"><span>Address</span><b>{h.address || 'Not available'}</b></div>
            <div className="kv"><span>Nearest station</span><b>{g.stations.length ? `${Math.min(...g.stations.map((s: any) => miles(s.lat, s.lng, h.lat, h.lng))).toFixed(1)} mi` : '-'}</b></div>
            <div className="acts">
              <button className="btn primary" onClick={() => goMap(act, h.id, h.lat, h.lng)}><Icon n="map" size={14} /> View on map</button>
              {h.player && <button className="btn" onClick={() => setRen({ kind: 'hospital', id: h.id, current: h.name })}><Icon n="edit" size={14} /> Rename</button>}
              {h.player && <a className="btn" href="#/shop/manage"><Icon n="plus" size={14} /> Add departments</a>}
            </div>
          </div>)}
      </div>
      {ren && <RenameModal {...ren} onClose={() => setRen(null)} />}
      {menu && <StatusModal g={g} callsign={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}
