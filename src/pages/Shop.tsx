import { useState } from 'react';
import CAT from '../shared/catalog.json';
import { act, simNow, TZ } from '../store';
import { Icon, Modal, toast, statusLabel, statusText } from '../ui';
import { PlaceMap } from '../PlaceMap';
import { VEH, BLD, bldMeta, UPG, HTYPE, DEPT, Tile, Badge, Meter, statusTone, svcOf } from '../meta';
import SVC from '../shared/services.json';

const ROLE_NOTE: Record<string, string> = { calls: 'Calls are generated in the area this building covers.', specialist: 'Unlocks its own specialist calls. It does not take everyday calls.', support: 'Holds support vehicles or services. It does not generate calls.' };
export const n = (x: number) => x.toLocaleString('en-GB');
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' });
export const bname = (code: string) => CAT.buildings.find((b) => b.code === code)?.name || code;
export const spacesOf = (st: any) => (st.spaces || 0) + 2 * (st.upgrades?.parking || 0);
export const usedOf = (g: any, st: any) => g.resources.filter((r: any) => r.stationId === st.id).length;
export const vname = (code: string) => (CAT.vehicles.find((v) => v.code === code) || { name: code }).name;

export const Cost = ({ cost }: { g?: any; cost: number }) => <div className="kv"><span>Cost</span><b>{cost ? `${n(cost)} credits` : 'Free'}</b></div>;
export const After = ({ g, cost }: { g: any; cost: number }) => <div className="kv"><span>Credits after</span><b>{n(g.credits - cost)}</b></div>;

/** Changes a name only after the player has seen what will change and confirmed it. */
export function RenameModal({ kind, id, current, onClose }: any) {
  const [val, setVal] = useState(current);
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); const r = await act({ type: 'RENAME', kind, id, name: val }); setBusy(false);
    if (r?.ok) { toast('ok', `Renamed to ${r.callsign || val.trim()}.`); onClose(); } else { toast('error', r?.error || 'Could not rename.'); setStep(1); }
  };
  const same = val.trim() === current || !val.trim();
  return (
    <Modal title={kind === 'vehicle' ? 'Rename vehicle' : kind === 'hospital' ? 'Rename hospital' : 'Rename building'} icon="edit" onClose={onClose}
      sub={step === 1 ? 'Choose a new name.' : 'Check the change and confirm.'}
      footer={step === 1 ? <><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={same} onClick={() => setStep(2)}>Next</button></>
        : <><button className="btn" onClick={() => setStep(1)} disabled={busy}>Back</button><button className="btn primary" onClick={go} disabled={busy}>Confirm rename</button></>}>
      {step === 1 ? <input className="search" autoFocus maxLength={kind === 'vehicle' ? 12 : 40} value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !same) setStep(2); }} />
        : <div className="hp-confirm"><div className="kv"><span>Current name</span><b>{current}</b></div><div className="kv"><span>New name</span><b>{kind === 'vehicle' ? val.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') : val.trim()}</b></div></div>}
    </Modal>
  );
}

export function Confirm({ title, lines, onYes, onClose, label = 'Confirm purchase' }: any) {
  const [busy, setBusy] = useState(false);
  return <Modal title={title} sub="Check the purchase and confirm." icon="shop" onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy} onClick={async () => { setBusy(true); await onYes(); setBusy(false); onClose(); }}>{label}</button></>}>
    <div className="hp-confirm">{lines}</div></Modal>;
}
export const run = async (a: any, ok: string) => { const r = await act(a); toast(r?.ok ? 'ok' : 'error', r?.ok ? ok : r?.error || 'Could not complete that.'); return r; };
/** The review shown before an upgrade or department is bought. */
export const upgradeConfirm = (g: any, where: string, effect: string | null, cost: number) => <>
  <div className="kv"><span>Where</span><b>{where}</b></div>{effect && <div className="kv"><span>Effect</span><b>{effect}</b></div>}<Cost cost={cost} /><After g={g} cost={cost} /></>;

function BuyVehicle({ g, v, onClose }: any) {
  const options = g.stations.filter((s: any) => v.at.includes(s.code));
  const free = options.filter((s: any) => usedOf(g, s) < spacesOf(s));
  const [sid, setSid] = useState(free[0]?.id || '');
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const st = g.stations.find((s: any) => s.id === sid);
  const go = async () => {
    setBusy(true); const r = await act({ type: 'SHOP_BUY_VEHICLE', code: v.code, stationId: sid }); setBusy(false);
    if (r?.ok) { toast('ok', `${v.name} ${r.callsign} bought.`); onClose(); } else { toast('error', r?.error || 'Could not buy.'); setStep(1); }
  };
  return (
    <Modal title={`Buy ${v.name}`} sub={step === 1 ? 'Choose where it will be based.' : 'Check the purchase and confirm.'} icon="truck" onClose={onClose}
      footer={step === 1 ? <><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!sid} onClick={() => setStep(2)}>Next: Review</button></>
        : <><button className="btn" onClick={() => setStep(1)} disabled={busy}>Back</button><button className="btn primary" disabled={busy} onClick={go}>Confirm purchase</button></>}>
      {step === 1 ? (
        <div className="hp-list">
          {options.map((s: any) => { const full = usedOf(g, s) >= spacesOf(s); return (
            <button key={s.id} disabled={full} className={`hp-row ${sid === s.id ? 'on' : ''}`} onClick={() => setSid(s.id)}>
              <Tile meta={BLD[s.code]} size={38} />
              <div className="hp-main"><div className="hp-name"><b>{s.name}</b></div><div className="muted small">{bname(s.code)}</div></div>
              <div className="hp-side"><b>{usedOf(g, s)} / {spacesOf(s)} spaces</b><span className="muted small">{full ? 'No free spaces' : 'Space available'}</span></div>
            </button>); })}
          {!options.length && <p className="empty">You need a {v.at.map(bname).join(' or ')} first.</p>}
        </div>
      ) : (
        <div className="hp-confirm">
          <div className="hp-big"><Tile meta={VEH[v.code]} size={36} /> <b>{v.name}</b></div>
          <div className="kv"><span>Based at</span><b>{st?.name}</b></div><div className="kv"><span>Crew</span><b>{v.crew === 1 ? 'One crew member' : `${v.crew} crew`} (included)</b></div>
          <Cost cost={v.cost} /><After g={g} cost={v.cost} />
        </div>
      )}
    </Modal>
  );
}

function Vehicles({ g, sv }: any) {
  const [buy, setBuy] = useState<any>(null);
  const [role, setRole] = useState('All');
  const list = CAT.vehicles.filter((v: any) => svcOf(v) === sv);
  const roles = ['All', ...Array.from(new Set(list.map((v: any) => VEH[v.code].role as string)))];
  return (<>
    <div className="tools">{roles.map((r) => <button key={r} className={'chipf ' + (role === r ? 'on' : '')} onClick={() => setRole(r)}>{r}</button>)}</div>
    <div className="shop-grid">
      {list.filter((v: any) => role === 'All' || VEH[v.code].role === role).map((v: any) => {
        const m = VEH[v.code], can = g.credits >= v.cost, base = g.stations.some((s: any) => v.at.includes(s.code));
        const owned = g.resources.filter((r: any) => r.type === v.code).length;
        return (
          <div className={`card2 t-${m.tone}`} key={v.code}>
            <div className="hd"><Tile meta={m} size={46} /><div style={{ flex: 1 }}><div className="code">{v.code}</div><h3>{v.name}</h3></div></div>
            <div className="row2"><Badge tone={m.tone}>{m.role}</Badge><Badge tone={v.crew === 2 ? 'indigo' : 'slate'} icon="users">{sv !== 'ambulance' ? `Crew of ${v.crew}` : v.crew === 2 ? 'Double crewed' : 'Single crewed'}</Badge>{v.code === 'R-PUMP' && <Badge tone="orange" icon="wrench">Cutting gear</Badge>}{owned > 0 && <Badge tone="green" icon="ok">{owned} owned</Badge>}</div>
            <div className="need">Based at</div>
            <div className="row2">{v.at.map((a: string) => <Badge key={a} tone={BLD[a].tone} icon={BLD[a].icon}>{bname(a)}</Badge>)}</div>
            <div className="foot"><span className="price"><Icon n="coins" size={16} />{n(v.cost)}</span>
              <button className="btn primary" disabled={!can || !base} title={!base ? 'You need a suitable building first' : !can ? 'Not enough credits' : ''} onClick={() => setBuy(v)}>{!base ? 'No base' : !can ? 'Too expensive' : 'Buy'}</button></div>
          </div>);
      })}
    </div>
    {buy && <BuyVehicle g={g} v={buy} onClose={() => setBuy(null)} />}
  </>);
}

const bPrice = (g: any, b: any) => (b.code === 'CUSTODY' && !g.stations.some((s: any) => s.code === 'CUSTODY') ? 0 : b.cost);
function Buildings({ g, sv }: any) {
  const [b, setB] = useState<any>(null);
  return (<>
    <div className="shop-grid">
      {CAT.buildings.filter((x: any) => svcOf(x) === sv).map((x: any) => {
        const m = BLD[x.code], have = g.stations.filter((s: any) => s.code === x.code).length, maxed = x.limit && have >= x.limit, price = x.code === 'CUSTODY' && !have ? 0 : x.cost;   // your first Custody Suite is free
        const vehs = CAT.vehicles.filter((v: any) => v.at.includes(x.code));
        return (
          <div className={`card2 t-${m.tone}`} key={x.code}>
            <div className="hd"><Tile meta={m} size={46} /><div style={{ flex: 1 }}><div className="code">{x.code}</div><h3>{x.name}</h3></div></div>
            <div className="row2"><Badge tone={x.spaces ? m.tone : 'slate'} icon="parking">{x.spaces ? `${x.spaces} parking spaces` : 'No parking'}</Badge>{(x as any).cells && <Badge tone="slate" icon="lock">{(x as any).cells} cells</Badge>}{x.role && <Badge tone={x.role === 'calls' ? 'red' : x.role === 'specialist' ? 'indigo' : 'slate'} title={ROLE_NOTE[x.role]}>{x.role === 'calls' ? 'Takes calls' : x.role === 'specialist' ? 'Specialist calls' : 'Support only'}</Badge>}{have > 0 && <Badge tone="green" icon="ok">{have} built</Badge>}</div>
            {x.upgrades.length > 0 && <><div className="need">Upgrades available</div><div className="row2">{x.upgrades.map((u: string) => <Badge key={u} tone={UPG[u].tone} icon={UPG[u].icon}>{(CAT.buildingUpgrades as any)[u].name}</Badge>)}</div></>}
            {vehs.length > 0 && <div className="need"><Icon n="truck" size={12} /> Holds {vehs.length} vehicle type{vehs.length > 1 ? 's' : ''}: {vehs.map((v: any) => v.code).join(', ')}</div>}
            <div className="foot"><span className="price"><Icon n="coins" size={16} />{price ? n(price) : 'Free'}{x.code === 'CUSTODY' && !have ? <small style={{ marginLeft: 6 }}>(your first one)</small> : null}</span>
              <button className="btn primary" disabled={g.credits < price || maxed} title={maxed ? 'You already have one' : ''} onClick={() => setB(x)}>{maxed ? 'Built' : g.credits < price ? 'Too expensive' : 'Build'}</button></div>
          </div>);
      })}
    </div>
    {b && <PlaceMap g={g} title={`Build ${b.name}`} sub="Click the map where you want it. Choose a name, then review." defaultName={`${b.name} ${g.stations.filter((s: any) => s.code === b.code).length + 1}`}
      confirmLabel={`Confirm and build${bPrice(g, b) ? ` for ${n(bPrice(g, b))} credits` : ''}`} onClose={() => setB(null)}
      summary={<><div className="kv"><span>Type</span><b>{b.name}</b></div><div className="kv"><span>Parking</span><b>{b.spaces} spaces</b></div>{b.service === 'fire' && CAT.fire.starter.calls.includes(b.code) && !g.fireStarter && <div className="kv"><span>Starter vehicle</span><b>{b.code === 'ON-CALL FS' ? 'One Water Pump, free' : 'One Rescue Pump, free'}</b></div>}{b.service === 'police' && (CAT as any).police.starter.calls.includes(b.code) && !g.policeStarter && <div className="kv"><span>Starter vehicles</span><b>Two Incident Response Vehicles, free</b></div>}{(b as any).cells ? <div className="kv"><span>Cells</span><b>{(b as any).cells}</b></div> : null}<Cost cost={bPrice(g, b)} /><After g={g} cost={bPrice(g, b)} /></>}
      onConfirm={async (lat: number, lng: number, name: string) => { const r = await act({ type: 'SHOP_BUY_BUILDING', code: b.code, lat, lng, name }); if (r?.ok) { toast('ok', r.starter ? `${r.name} built, with ${r.starter}.` : `${r.name} built.`); setB(null); } return r; }} />}
  </>);
}

function Hospitals({ g }: any) {
  const [h, setH] = useState<any>(null);
  return (<>
    <p className="sub">A hospital you build is a destination for your crews, with its own busy and quiet periods. It opens with A&E, and you add departments from Manage. What it can treat depends on its departments.</p>
    <div className="shop-grid">
      {CAT.hospitalTypes.map((t: any) => {
        const m = HTYPE[t.code];
        return (
          <div className={`card2 t-${m.tone}`} key={t.code}>
            <div className="hd"><Tile meta={m} size={46} /><div style={{ flex: 1 }}><div className="code">HOSPITAL</div><h3>{t.name}</h3></div></div>
            <div className="need">Departments you can add</div>
            <div className="row2">{t.depts.map((d: string) => <Badge key={d} tone={DEPT[d].tone} icon={DEPT[d].icon}>{(CAT.departments as any)[d].name}</Badge>)}</div>
            <div className="foot"><span className="price"><Icon n="coins" size={16} />{n(t.cost)}</span><button className="btn primary" disabled={g.credits < t.cost} onClick={() => setH(t)}>{g.credits < t.cost ? 'Too expensive' : 'Build'}</button></div>
          </div>);
      })}
    </div>
    {h && <PlaceMap g={g} title={`Build ${h.name}`} sub="Click the map where you want the hospital. Choose a name, then review." defaultName={`${h.name} ${(g.playerHospitals || []).length + 1}`}
      confirmLabel={`Confirm and build for ${n(h.cost)} credits`} onClose={() => setH(null)}
      summary={<><div className="kv"><span>Type</span><b>{h.name}</b></div><div className="kv"><span>Starts with</span><b>Accident & Emergency</b></div><Cost cost={h.cost} /><After g={g} cost={h.cost} /></>}
      onConfirm={async (lat: number, lng: number, name: string) => { const r = await act({ type: 'SHOP_BUY_HOSPITAL', hType: h.code, lat, lng, name }); if (r?.ok) { toast('ok', `${r.name} built.`); setH(null); } return r; }} />}
  </>);
}

function Manage({ g }: any) {
  const [ren, setRen] = useState<any>(null);
  const [buy, setBuy] = useState<any>(null);
  const [q, setQ] = useState('');
  const [base, setBase] = useState('all');
  const now = simNow(g);
  const spaces = g.stations.reduce((a: number, s: any) => a + spacesOf(s), 0);
  const onDuty = g.resources.filter((r: any) => r.status !== 'END OF SHIFT').length;
  const vehicles = g.resources.filter((r: any) => (base === 'all' || r.stationId === base) && (`${r.callsign} ${vname(r.type)} ${r.station}`.toLowerCase().includes(q.toLowerCase())));
  return (<>
    <div className="kpis">
      <div className="kpi"><Tile meta={{ icon: 'coins', tone: 'amber' }} /><div><b>{n(g.credits)}</b><small>Credits</small></div></div>
      <div className="kpi"><Tile meta={{ icon: 'building', tone: 'blue' }} /><div><b>{g.stations.length}</b><small>Buildings</small></div></div>
      <div className="kpi"><Tile meta={{ icon: 'truck', tone: 'green' }} /><div><b>{onDuty} / {g.resources.length}</b><small>Vehicles on duty</small></div></div>
      <div className="kpi"><Tile meta={{ icon: 'parking', tone: 'indigo' }} /><div><b>{g.resources.length} / {spaces}</b><small>Parking used</small></div></div>
      <div className="kpi"><Tile meta={{ icon: 'hospital', tone: 'red' }} /><div><b>{(g.playerHospitals || []).length}</b><small>Hospitals</small></div></div>
    </div>

    <div className="sec-h"><Icon n="building" size={18} /><h2>Buildings</h2><span className="spacer" /><a className="btn" href="#/shop/buildings"><Icon n="plus" size={14} /> Build another</a></div>
    <div className="shop-grid">
      {g.stations.map((st: any) => {
        const b: any = CAT.buildings.find((x) => x.code === st.code), m = bldMeta(g, st), used = usedOf(g, st), sp = spacesOf(st);
        return (
          <div className={`card2 t-${m.tone}`} key={st.id}>
            <div className="hd"><Tile meta={m} size={44} /><div style={{ flex: 1, minWidth: 0 }}><div className="code">{b?.name.toUpperCase()}</div><h3>{st.name}</h3></div>
              <button className="iconbtn" title="Rename" aria-label="Rename" onClick={() => setRen({ kind: 'building', id: st.id, current: st.name })}><Icon n="edit" size={14} /></button></div>
            <div><div className="row between small"><span className="muted">Parking</span><b>{used} of {sp}</b></div><Meter wide v={sp ? (used / sp) * 100 : 0} tone={used >= sp ? 'red' : m.tone} /></div>
            <div className="row2">
              {(b?.upgrades || []).map((u: string) => { const d: any = (CAT.buildingUpgrades as any)[u], have = st.upgrades?.[u] || 0, max = have >= d.max, um = UPG[u];
                return <button key={u} className={`upbtn t-${um.tone} ${max ? 'owned' : ''}`} disabled={max || g.credits < d.cost} title={d.what}
                  onClick={() => setBuy({ title: `Buy ${d.name}`, lines: upgradeConfirm(g, st.name, d.what, d.cost), run: () => run({ type: 'SHOP_UPGRADE_BUILDING', stationId: st.id, upgrade: u }, `${d.name} added.`) })}>
                  <Icon n={max ? 'ok' : um.icon} size={14} />{d.name}{d.max > 1 ? ` ${have}/${d.max}` : ''}{!max && <small>{n(d.cost)}</small>}</button>; })}
              {!(b?.upgrades || []).length && <span className="muted small">No upgrades for this building.</span>}
            </div>
          </div>);
      })}
    </div>

    <div className="sec-h"><Icon n="hospital" size={18} /><h2>Hospitals you have built</h2><span className="spacer" /><a className="btn" href="#/shop/hospitals"><Icon n="plus" size={14} /> Build another</a></div>
    {!(g.playerHospitals || []).length && <p className="empty">You have not built a hospital yet.</p>}
    <div className="shop-grid">
      {(g.playerHospitals || []).map((h: any) => { const t: any = CAT.hospitalTypes.find((x) => x.code === h.type), m = HTYPE[h.type];
        return (
          <div className={`card2 t-${m.tone}`} key={h.id} style={{ gridColumn: 'span 1' }}>
            <div className="hd"><Tile meta={m} size={44} /><div style={{ flex: 1, minWidth: 0 }}><div className="code">{t.name.toUpperCase()}</div><h3>{h.name}</h3></div>
              <button className="iconbtn" title="Rename" aria-label="Rename" onClick={() => setRen({ kind: 'hospital', id: h.id, current: h.name })}><Icon n="edit" size={14} /></button></div>
            <div className="need">{h.depts.length} of {t.depts.length} departments open</div>
            <Meter wide v={(h.depts.length / t.depts.length) * 100} tone={m.tone} />
            <div className="row2">
              {t.depts.map((d: string) => { const dd: any = (CAT.departments as any)[d], owned = h.depts.includes(d), dm = DEPT[d];
                return <button key={d} className={`upbtn t-${dm.tone} ${owned ? 'owned' : ''}`} disabled={owned || g.credits < dd.cost}
                  onClick={() => setBuy({ title: `Add ${dd.name}`, lines: upgradeConfirm(g, h.name, null, dd.cost), run: () => run({ type: 'SHOP_BUY_DEPT', hospitalId: h.id, dept: d }, `${dd.name} added.`) })}>
                  <Icon n={owned ? 'ok' : dm.icon} size={14} />{dd.name}{!owned && <small>{n(dd.cost)}</small>}</button>; })}
            </div>
          </div>); })}
    </div>

    <div className="sec-h"><Icon n="truck" size={18} /><h2>Vehicles</h2><span className="spacer" /><a className="btn" href="#/shop/vehicles"><Icon n="plus" size={14} /> Buy a vehicle</a></div>
    <div className="tools">
      <input className="search" placeholder="Search callsign, type or base…" value={q} onChange={(e) => setQ(e.target.value)} />
      <select value={base} onChange={(e) => setBase(e.target.value)}><option value="all">All bases</option>{g.stations.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
    </div>
    <div className="vlist">
      {vehicles.map((r: any) => { const m = VEH[r.type] || VEH.DCA;
        return (
          <div className="vrow" key={r.callsign}>
            <Tile meta={m} size={40} />
            <div className="vmain"><b className="mono">{r.callsign}</b> <span className="muted small">{vname(r.type)}</span>
              <div className="muted small">{r.station} · {r.status === 'END OF SHIFT' ? 'Off duty' : `Shift ${hhmm(r.shiftStart)} to ${hhmm(r.shiftEnd)}`}</div></div>
            <Badge tone={r.staffing === 'days' ? 'amber' : 'indigo'} icon="clock">{r.staffing === 'days' ? 'Days only' : '24 hours'}</Badge>
            <Badge tone={statusTone(r.status)}>{statusLabel(statusText(r, now))}</Badge>
            <div className="vcond"><span>Fuel <Meter v={r.fuel ?? 100} /></span><span>Clean <Meter v={r.clean ?? 100} /></span><span>Condition <Meter v={r.health ?? 100} /></span></div>
            <button className="iconbtn" title="Rename" aria-label="Rename" onClick={() => setRen({ kind: 'vehicle', id: r.callsign, current: r.callsign })}><Icon n="edit" size={14} /></button>
          </div>); })}
      {!vehicles.length && <p className="empty">No vehicles match.</p>}
    </div>
    {ren && <RenameModal {...ren} onClose={() => setRen(null)} />}
    {buy && <Confirm title={buy.title} lines={buy.lines} onYes={buy.run} onClose={() => setBuy(null)} />}
  </>);
}

export default function Shop({ g, route }: { g: any; route: string }) {
  const tab = route.split('/')[2] || 'vehicles';
  const [sv, setSv] = useState<string>('ambulance');
  const tabs: [string, string, string][] = [['vehicles', 'Vehicles', 'truck'], ['buildings', 'Buildings', 'building'], ['hospitals', 'Hospitals', 'hospital'], ['manage', 'Manage', 'settings']];
  return (
    <div className="page wide">
      <div className="row between"><div><h1>Shop</h1><p className="sub">Spend credits on vehicles, buildings and hospitals. Every purchase is checked with you first.</p></div><div className="pill credits"><Icon n="coins" size={15} /> {n(g.credits)}</div></div>
      <div className="tabs2">{tabs.map(([k, l, i]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { window.location.hash = '#/shop/' + k; }}><Icon n={i} size={14} /> {l}</button>)}</div>
      {(tab === 'vehicles' || tab === 'buildings') && <div className="seg" role="tablist" aria-label="Service" style={{ marginBottom: 12 }}>{SVC.order.map((k) => <button key={k} role="tab" aria-selected={sv === k} className={sv === k ? 'on' : ''} onClick={() => setSv(k)}>{(SVC.services as any)[k].name}</button>)}</div>}
      {tab === 'vehicles' ? <Vehicles key={sv} g={g} sv={sv} /> : tab === 'buildings' ? <Buildings g={g} sv={sv} /> : tab === 'hospitals' ? <Hospitals g={g} /> : <Manage g={g} />}
    </div>
  );
}
