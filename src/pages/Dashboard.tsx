import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { catShort } from '../themes';
import { act, fmtClock, useTicker, mmss, simNow } from '../store';
import { history } from '../dashHistory';
import { useService, svcOf } from '../serviceView';
import { openIncident, Icon } from '../ui';
import './dashboard.css';

type Item = { id: string; w: number; h: number };
type Def = { id: string; title: string; blurb: string; w: number; h: number; minW: number; minH: number; maxW: number; maxH: number; link?: [string, string]; scroll?: boolean };
const DEFS: Def[] = [
  { id: 'kpis', title: 'Live numbers', blurb: 'Open incidents, waiting, calls, vehicles and response, with trends.', w: 12, h: 2, minW: 4, minH: 2, maxW: 12, maxH: 3 },
  { id: 'waiting', title: 'Waiting for a vehicle', blurb: 'Incidents with no vehicle yet, against their target.', w: 6, h: 4, minW: 3, minH: 2, maxW: 12, maxH: 7, link: ['#/stacks', 'Stacks'], scroll: true },
  { id: 'fleet', title: 'Fleet status', blurb: 'Where every vehicle is in its cycle.', w: 4, h: 3, minW: 3, minH: 2, maxW: 8, maxH: 5, link: ['#/resources', 'Resources'] },
  { id: 'categories', title: 'Open by category', blurb: 'Open incidents in each category.', w: 4, h: 3, minW: 3, minH: 2, maxW: 8, maxH: 5 },
  { id: 'perf', title: 'Performance', blurb: 'Targets met, response time and call handling.', w: 4, h: 3, minW: 3, minH: 2, maxW: 8, maxH: 5 },
  { id: 'demand', title: 'Demand, last 10 minutes', blurb: 'A live chart of incidents, vehicles and calls.', w: 8, h: 3, minW: 4, minH: 2, maxW: 12, maxH: 5 },
  { id: 'calls', title: 'Calls', blurb: 'Ringing and active calls, plus call volume.', w: 4, h: 3, minW: 3, minH: 2, maxW: 8, maxH: 5, link: ['#/calls', 'Call Taking'], scroll: true },
  { id: 'hospitals', title: 'Hospital load', blurb: 'How busy each hospital is, and any diverts.', w: 4, h: 3, minW: 3, minH: 2, maxW: 8, maxH: 6, link: ['#/hospitals', 'Hospitals'], scroll: true },
  { id: 'activity', title: 'Activity', blurb: 'The latest things to happen in the control room.', w: 4, h: 3, minW: 3, minH: 2, maxW: 8, maxH: 7, scroll: true },
  { id: 'shift', title: 'Your shift', blurb: 'Your operator details, shift time, credits and career.', w: 4, h: 3, minW: 3, minH: 2, maxW: 8, maxH: 5 },
  { id: 'actions', title: 'Quick actions', blurb: 'Shortcuts to common jobs.', w: 4, h: 2, minW: 3, minH: 1, maxW: 12, maxH: 3 },
];
const DEF = new Map(DEFS.map((d) => [d.id, d]));
const DEFAULT: Item[] = DEFS.filter((d) => d.id !== 'actions').map((d) => ({ id: d.id, w: d.w, h: d.h }));
const COLS = 12, GAP = 14, ROW = 84;

const FLEET: [string, string, string[]][] = [
  ['Available', '#7dd3fc', ['AVAILABLE', 'CLEAR']], ['At / to post', '#ffdd00', ['AT POST', 'TO POST']],
  ['Allocated', '#7c3aed', ['ALLOCATED']], ['Mobile', '#dc2626', ['MOBILE']], ['At scene', '#ea580c', ['AT SCENE']],
  ['Transporting', '#ca8a04', ['TRANSPORTING']], ['Hospital / handover', '#0d9488', ['AT HOSPITAL', 'HANDOVER']], ['Custody', '#0d9488', ['AT CUSTODY', 'BOOKING IN']],
  ['Meal break', '#64748b', ['MEAL BREAK']], ['Out of service', '#6b7280', ['OOS AVAILABLE', 'OOS UNAVAILABLE', 'END OF SHIFT']], ['Crew emergency', '#b91c1c', ['CREW EMERGENCY']],
];
const colourOf = (status: string) => FLEET.find((f) => f[2].includes(status))?.[1] || '#6b7280';
const clean = (items: any): Item[] => {
  if (!Array.isArray(items)) return DEFAULT; const seen = new Set<string>(); const out: Item[] = [];
  for (const it of items) { const d = DEF.get(it?.id); if (!d || seen.has(it.id)) continue; seen.add(it.id); out.push({ id: it.id, w: Math.max(d.minW, Math.min(d.maxW, Math.round(it.w) || d.w)), h: Math.max(d.minH, Math.min(d.maxH, Math.round(it.h) || d.h)) }); }
  return out;
};

function Spark({ data, colour, min = 0 }: { data: number[]; colour: string; min?: number }) {
  if (data.length < 2) return null; const max = Math.max(1, ...data), lo = Math.min(min, ...data), r = max - lo || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${34 - ((v - lo) / r) * 30}`).join(' ');
  return <svg viewBox="0 0 100 36" preserveAspectRatio="none"><polygon points={`0,36 ${pts} 100,36`} fill={colour} opacity=".18" /><polyline points={pts} fill="none" stroke={colour} strokeWidth="1.8" vectorEffect="non-scaling-stroke" /></svg>;
}

export default function Dashboard({ g }: { g: any }) {
  useTicker(1000);
  const saved = useMemo(() => clean(g.settings?.dashboard?.items), [JSON.stringify(g.settings?.dashboard?.items)]);
  const [draft, setDraft] = useState<Item[] | null>(null), [edit, setEdit] = useState(false), [picker, setPicker] = useState(false);
  const [drag, setDrag] = useState<string | null>(null), [rs, setRs] = useState<string | null>(null);
  const items = draft || saved; const itemsRef = useRef(items); itemsRef.current = items;
  const grid = useRef<HTMLDivElement>(null);
  const commit = (list: Item[]) => { setDraft(null); act({ type: 'SETTINGS_SET', patch: { dashboard: { items: list } } }); };

  // ---- smooth re-ordering (FLIP) ----
  // Positions are measured relative to the grid, so scrolling never looks like movement. It only runs when the layout changes.
  const prev = useRef<Map<string, { x: number; y: number }>>(new Map());
  const layoutKey = items.map((x) => `${x.id}:${x.w}x${x.h}`).join('|');
  useLayoutEffect(() => {
    const el = grid.current; if (!el) return; const base = el.getBoundingClientRect(), next = new Map<string, { x: number; y: number }>();
    el.querySelectorAll<HTMLElement>('[data-wid]').forEach((n) => {
      const id = n.dataset.wid!, r = n.getBoundingClientRect(), cur = { x: r.left - base.left, y: r.top - base.top }; next.set(id, cur); const p = prev.current.get(id);
      if (p && id !== rs && (Math.abs(p.x - cur.x) > 2 || Math.abs(p.y - cur.y) > 2) && !document.documentElement.classList.contains('reduce-motion')) n.animate([{ transform: `translate(${p.x - cur.x}px,${p.y - cur.y}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }); prev.current = next;
  }, [layoutKey]);

  // ---- drag to re-order ----
  const startDrag = (e: React.PointerEvent, id: string) => {
    if (!edit || e.button !== 0 || (e.target as HTMLElement).closest('button')) return; e.preventDefault(); setDrag(id); let last = 0;
    const move = (ev: PointerEvent) => {
      const t = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('[data-wid]') as HTMLElement | null; const now = Date.now();
      if (!t || t.dataset.wid === id || now - last < 180) return; const cur = itemsRef.current.slice(), from = cur.findIndex((x) => x.id === id), to = cur.findIndex((x) => x.id === t.dataset.wid);
      if (from < 0 || to < 0) return; const [m] = cur.splice(from, 1); cur.splice(to, 0, m); last = now; setDraft(cur);
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setDrag(null); setDraft((d) => { if (d) commit(d); return null; }); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  // ---- drag to resize ----
  const startResize = (e: React.PointerEvent, id: string) => {
    e.preventDefault(); e.stopPropagation(); const def = DEF.get(id)!, it = itemsRef.current.find((x) => x.id === id)!, gw = grid.current!.clientWidth, colStep = (gw - GAP * (COLS - 1)) / COLS + GAP, rowStep = ROW + GAP;
    const x0 = e.clientX, y0 = e.clientY, w0 = it.w, h0 = it.h; setRs(id);
    const move = (ev: PointerEvent) => {
      const w = Math.max(def.minW, Math.min(def.maxW, Math.round(w0 + (ev.clientX - x0) / colStep))), h = Math.max(def.minH, Math.min(def.maxH, Math.round(h0 + (ev.clientY - y0) / rowStep)));
      setDraft(itemsRef.current.map((x) => x.id === id ? { ...x, w, h } : x));
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setRs(null); setDraft((d) => { if (d) commit(d); return null; }); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  useEffect(() => { if (!edit) setPicker(false); }, [edit]);

  // ---- the numbers ----
  const now = simNow(g), hist = history();
  const [sv] = useService(g);   // each window shows one service
  const amb = g.resources.filter((r: any) => svcOf(r) === sv);
  const count = (s: string) => amb.filter((r: any) => r.status === s).length;
  const open = g.incidents.filter((i: any) => i.status !== 'CLEARED' && svcOf(i) === sv);
  const waiting = open.filter((i: any) => i.status === 'UNALLOCATED' && !i.pending);
  const free = ['AT POST', 'TO POST', 'CLEAR', 'AVAILABLE'].reduce((n, x) => n + count(x), 0);
  const busyN = ['ALLOCATED', 'MOBILE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL', 'HANDOVER', 'AT CUSTODY', 'BOOKING IN'].reduce((n, x) => n + count(x), 0);
  const out = amb.length - free - busyN;
  const ringing = g.calls.queue.filter((c: any) => c.state === 'ringing').length, active = g.calls.queue.filter((c: any) => c.state === 'active');
  const lastHour = g.incidents.filter((i: any) => now - i.createdAt < 3600000).length;
  const fs = g.stats[sv] || { targetsMet: 0, targetsMissed: 0, respTotal: 0, respCount: 0 };
  const st = sv === 'ambulance' ? g.stats : { ...g.stats, ...fs }, judged = st.targetsMet + st.targetsMissed, pct = judged ? Math.round((st.targetsMet / judged) * 100) : 0;
  const avgResp = st.respCount ? Math.round(st.respTotal / st.respCount) : 0;
  const fleet = FLEET.map(([label, colour, sts]) => ({ label, colour, n: amb.filter((r: any) => sts.includes(r.status)).length })).filter((x) => x.n);
  const hr = Number(new Date(now).toLocaleString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false })) % 24;
  const hello = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const phase = g.calls.mods?.phase || 'Normal';
  const avail = g.mapData?.available?.[g.region.id], lv = g.mapData?.live;
  const series = (k: 'open' | 'waiting' | 'avail' | 'busy' | 'ringing') => hist.map((s) => s[k]);

  const body = (id: string) => {
    switch (id) {
      case 'kpis': return <div className="kp">
        {[['Open incidents', open.length, series('open'), '#8b5cf6', false], ['Waiting for a vehicle', waiting.length, series('waiting'), '#ef4444', waiting.length > 0],
          ['Vehicles available', `${free}/${amb.length}`, series('avail'), '#22c55e', false], ['On jobs', busyN, series('busy'), '#f59e0b', false],
          ['Calls ringing', ringing, series('ringing'), '#38bdf8', false], ['Incidents, last hour', lastHour, [], '#14b8a6', false],
          ['Average response', avgResp ? mmss(avgResp) : 'n/a', [], '#a78bfa', false]].map(([l, v, d, c, w]: any) => <div key={l} className={w ? 'warn' : ''}><span>{l}</span><b>{v}</b><Spark data={d} colour={c} /></div>)}</div>;
      case 'waiting': return waiting.length === 0 ? <div className="dempty"><b>All clear</b>No incident is waiting for a vehicle.</div> : <div className="dlist">
        {[...waiting].sort((a: any, b: any) => a.category - b.category || a.createdAt - b.createdAt).map((i: any) => { const tgt = g.rules?.targets?.[i.category] || 0, el = Math.max(0, (now - i.createdAt) / 1000), p = tgt ? Math.min(1, el / tgt) : 0;
          return <div key={i.id} className="row2" onClick={() => openIncident(i.id)}><span className={'tag cat' + i.category}>{catShort(i.category)}</span><div className="grow"><div className="grow">{i.location}</div>{tgt > 0 && <div className="pbar"><i style={{ width: `${p * 100}%`, background: p > 0.85 ? 'var(--danger)' : p > 0.6 ? '#f59e0b' : 'var(--ok)' }} /></div>}</div><span className="t" style={p >= 1 ? { color: 'var(--danger)' } : undefined}>{mmss(el)}</span></div>; })}</div>;
      case 'fleet': { const tot = amb.length || 1; let off = 0; const R = 15.9;
        return amb.length === 0 ? <p className="dempty">No vehicles.</p> : <div className="donutw"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r={R} fill="none" stroke="var(--line)" strokeWidth="5" />
          {fleet.map((x) => { const len = (x.n / tot) * 100; const el = <circle key={x.label} cx="20" cy="20" r={R} fill="none" stroke={x.colour} strokeWidth="5" strokeDasharray={`${Math.max(0, len - 0.6)} ${100 - len + 0.6}`} strokeDashoffset={-off} transform="rotate(-90 20 20)" style={{ transition: 'all .8s' }} />; off += len; return el; })}
          <text x="20" y="21" textAnchor="middle" fontSize="8" fontWeight="800" fill="currentColor">{amb.length}</text><text x="20" y="26.5" textAnchor="middle" fontSize="2.8" fill="var(--muted)">VEHICLES</text></svg>
          <div className="legend">{fleet.map((x) => <span key={x.label}><em style={{ background: x.colour }} />{x.label}<b>{x.n}</b></span>)}</div></div>; }
      case 'categories': { const C = (sv === 'fire' ? [11, 12, 13] : sv === 'police' ? [21, 22, 23, 24, 25] : [1, 2, 3, 4, 5]).map((c) => ({ c, n: open.filter((i: any) => i.category === c).length })), m = Math.max(1, ...C.map((x) => x.n));
        return <div className="dbars">{C.map(({ c, n }) => <div className="catrow" key={c}><b style={{ width: 54 }}>{catShort(c)}</b><div className="bar"><i style={{ width: `${(n / m) * 100}%`, background: `var(--c${c})` }} /></div><span className="mono">{n}</span></div>)}</div>; }
      case 'perf': { const C = 2 * Math.PI * 40, arc = C / 2; return <div className="dgauge"><svg viewBox="0 0 100 62"><path d="M10 54 A40 40 0 0 1 90 54" fill="none" stroke="var(--line)" strokeWidth="10" strokeLinecap="round" /><path d="M10 54 A40 40 0 0 1 90 54" fill="none" stroke={pct >= 85 ? '#22c55e' : pct >= 60 ? '#f59e0b' : '#ef4444'} strokeWidth="10" strokeLinecap="round" opacity={judged ? 1 : 0} strokeDasharray={`${(arc * (judged ? pct : 0)) / 100} ${C}`} style={{ transition: 'all .8s' }} /><text x="50" y="48" textAnchor="middle" fontSize="19" fontWeight="800" fill="currentColor">{judged ? pct + '%' : '–'}</text><text x="50" y="58" textAnchor="middle" fontSize="6" fill="var(--muted)">TARGETS MET</text></svg>
        <div className="gs"><div><b>{st.callsHandled}</b><span>Calls handled</span></div><div><b>{st.callsAbandoned}</b><span>Abandoned</span></div><div><b>{avgResp ? mmss(avgResp) : 'n/a'}</b><span>Avg response</span></div><div><b>{st.targetsMissed}</b><span>Targets missed</span></div></div></div>; }
      case 'demand': { const L = [['Open incidents', series('open'), '#8b5cf6'], ['Vehicles available', series('avail'), '#22c55e'], ['Waiting', series('waiting'), '#ef4444']] as [string, number[], string][]; const max = Math.max(4, ...L.flatMap((x) => x[1]));
        return <><svg viewBox="0 0 300 100" preserveAspectRatio="none" style={{ flex: 1, minHeight: 0, width: '100%' }}>{[0.25, 0.5, 0.75].map((y) => <line key={y} x1="0" x2="300" y1={y * 100} y2={y * 100} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="3 4" />)}
          {L.map(([n, d, c]) => d.length > 1 && <polyline key={n} fill="none" stroke={c} strokeWidth="2" vectorEffect="non-scaling-stroke" points={d.map((v, i) => `${(i / (d.length - 1)) * 300},${96 - (v / max) * 90}`).join(' ')} />)}</svg>
          <div className="legend2">{L.map(([n, , c]) => <span key={n}><em style={{ background: c }} />{n}</span>)}<span style={{ marginLeft: 'auto' }}>peak {max}</span></div></>; }
      case 'calls': return <div className="dlist">
        <div className="row2" style={{ cursor: 'default' }}><span className="grow">{g.calls.autoTaking ? 'Auto Call Taking is on' : `Mode: ${g.calls.mode === 'auto' ? 'Automatic' : 'Manual'}`}</span><span className={'phase ' + String(phase).split(' ')[0]}>{phase}</span></div>
        {g.calls.queue.length === 0 ? <p className="dempty" style={{ margin: '12px auto' }}>No calls waiting.</p> : g.calls.queue.map((c: any) => <a key={c.id} href="#/calls" className={'row2' + (c.state === 'ringing' ? ' ringing' : '')} style={{ textDecoration: 'none', color: 'inherit' }}><span className={'tag ' + (c.state === 'ringing' ? 'cat2' : 'grey')}>{c.state}</span><span className="grow mono">{c.number}</span><span className="t">{mmss((now - c.createdAt) / 1000)}</span></a>)}</div>;
      case 'hospitals': return <div className="dhosp">{(g.hospitals || []).length === 0 ? <p className="dempty">No hospitals set up.</p> : g.hospitals.map((h: any) => { const L = h.load < 0.5 ? ['Normal', '#22c55e'] : h.load < 0.7 ? ['Busy', '#f59e0b'] : h.load < 0.88 ? ['Under pressure', '#f97316'] : ['Critical', '#ef4444'];
        return <div className="h" key={h.id}><div><b>{h.short || h.name}</b><span className="lv" style={{ color: h.divertUntil > 0 ? '#ef4444' : L[1] }}>{h.divertUntil > 0 ? 'Diverted' : L[0]}</span></div><div className="pbar"><i style={{ width: `${Math.round(h.load * 100)}%`, background: L[1] }} /></div></div>; })}</div>;
      case 'activity': return g.events.length === 0 ? <p className="dempty">Nothing has happened yet.</p> : <ul className="dfeed">{g.events.slice(0, 14).map((e: any) => <li key={e.id} className={e.kind}><span className="mono">{fmtClock(e.t, g.settings.timeFormat === '24h', false)}</span>{e.text}</li>)}</ul>;
      case 'shift': { const o = g.operator, sh = o.shift, dur = sh ? Math.max(0, Date.now() - sh.signedOnAt) : 0; return <div className="dshift"><div className="who">{o.avatar ? <img src={o.avatar} alt="" /> : <span className="ph"><Icon n="user" size={22} /></span>}<div><b>{o.name}</b><span>Operator {o.id} · {o.role || 'Call Taker and Dispatcher'}</span></div></div>
        <div className="kv"><div><b>{sh ? `Desk ${sh.desk}` : 'Not signed on'}</b><span>{sh ? `On shift ${Math.floor(dur / 3600000)}h ${String(Math.floor((dur % 3600000) / 60000)).padStart(2, '0')}m` : 'Shift'}</span></div><div><b>◎ {g.credits.toLocaleString('en-GB')}</b><span>Credits</span></div><div><b>{st.callsHandled}</b><span>Calls handled</span></div><div><b>{st.targetsMet}</b><span>Targets met</span></div></div></div>; }
      case 'actions': return <div className="dqa"><button className="btn primary" onClick={() => act({ type: 'CALL_GENERATE' })}>Generate 999 call</button><a className="btn" href="#/calls">Calls</a><a className="btn" href="#/stacks">Stacks</a><a className="btn" href="#/map">Map</a><a className="btn" href="#/resources">Resources</a><a className="btn" href="#/shop">Shop</a></div>;
    }
    return null;
  };

  const hidden = DEFS.filter((d) => !items.some((x) => x.id === d.id));
  const clock = new Date(now).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour12: false }), date = new Date(now).toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="page dash">
      <div className="dash-top">
        <div className="dash-hello"><h1>{hello}, Operator {g.operator.id}</h1><p><span className="dlive"><i />LIVE</span>{g.region.name} · {sv} service<span className={'phase ' + String(phase).split(' ')[0]}>{phase}</span></p></div>
        <div className="dash-clock"><b>{clock}</b><span>{date}</span></div>
        <div className="dash-actions">
          {edit && <><button className="btn" onClick={() => setPicker(!picker)}>Add widget{hidden.length ? ` (${hidden.length})` : ''}</button><button className="btn" onClick={() => commit(DEFAULT)}>Reset layout</button></>}
          <button className={'btn ' + (edit ? 'primary' : '')} onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Customise'}</button>
        </div>
      </div>
      {!avail && lv && ((lv.routesFailed >= 3 && lv.routesOk === 0) || (lv.addrFailed >= 3 && lv.addresses === 0)) && (
        <div className="card notice" style={{ marginBottom: 14 }}><div><b>Having trouble reaching the live map services</b><p className="sub" style={{ margin: '2px 0 0' }}>The game keeps working with sample addresses and straight-line travel. {lv.lastError}</p></div><a className="btn primary" href="#/settings/maps">Check connection</a></div>)}
      {edit && <p className="sub" style={{ margin: '-6px 0 14px' }}>Drag a widget by its title to move it. Drag the corner to resize it. Changes save automatically.</p>}
      {picker && <div className="dpick"><h3>Add a widget</h3><p>{hidden.length ? 'Pick one to add it to the bottom of your dashboard.' : 'Every widget is already on your dashboard.'}</p>
        {hidden.map((d) => <button key={d.id} className="item" onClick={() => { commit([...items, { id: d.id, w: d.w, h: d.h }]); }}><div><b>{d.title}</b><span>{d.blurb}</span></div><i>+</i></button>)}</div>}
      <div ref={grid} className={'dgrid' + (edit ? ' edit' : '')}>
        {items.map((it) => { const d = DEF.get(it.id)!; return (
          <section key={it.id} data-wid={it.id} className={'dw' + (drag === it.id ? ' dragging' : '') + (rs === it.id ? ' resizing' : '')} style={{ gridColumn: `span ${it.w}`, gridRow: `span ${it.h}` }}>
            <div className="dw-h" onPointerDown={(e) => startDrag(e, it.id)}><h2>{d.title}</h2>
              {!edit && d.link && <a className="dw-link" href={d.link[0]}>{d.link[1]} →</a>}
              {edit && <button className="dw-x" title="Remove this widget" onClick={() => commit(items.filter((x) => x.id !== it.id))}>×</button>}</div>
            <div className={'dw-b' + (d.scroll ? ' scroll' : '')}>{body(it.id)}</div>
            <svg className="dw-grip" viewBox="0 0 22 22" onPointerDown={(e) => startResize(e, it.id)}><path d="M20 8L8 20M20 14L14 20" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
            <span className="dw-size">{it.w} × {it.h}</span>
          </section>); })}
      </div>
      {items.length === 0 && <div className="card" style={{ textAlign: 'center', marginTop: 20 }}><p className="sub">Your dashboard is empty.</p><button className="btn primary" onClick={() => { setEdit(true); setPicker(true); }}>Add a widget</button></div>}
    </div>
  );
}
