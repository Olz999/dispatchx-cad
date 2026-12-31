import Auth, { wantsGuest, setGuest, onboardPending, setOnboardPending } from './auth/Auth';
import ShiftSignOn from './auth/ShiftSignOn';
import Onboarding from './auth/Onboarding';
import { useAccount, accountsReady, accounts } from './accounts';
import { useEffect, useRef, useState } from 'react';
import { playAlert, notif, isSoundLeader, SOUNDS, EVENTS } from './sounds';
import { useGame, act, getState, simNow, useTicker, fmtClock, STACKS, TZ } from './store';
import { useTheme } from './theme';
import Dashboard from './pages/Dashboard';
import Calls from './pages/Calls';
import Stacks from './pages/Stacks';
import Resources from './pages/Resources';
import MapPage from './pages/MapPage';
import Settings from './pages/Settings';
import Shop from './pages/Shop';
import Hospitals from './pages/Hospitals';
import Buildings from './pages/Buildings';
import Ssp from './pages/Ssp';
import logoUrl from './assets/logo.png';
import { userPrefs, fmtDate } from './prefs';
import { PlaceMap } from './PlaceMap';
import IncidentWindow from './pages/IncidentWindow';
import Loading from './Loading';
import { UpdatePrompt } from './UpdatePrompt';
import { ServiceSwitch } from './serviceView';
import ShiftSummaryScreen, { buildSummary, type Summary } from './auth/ShiftSummary';
import { Confirm } from './pages/sx';
import { Toaster, FlowModals, openIncident, Icon, Modal } from './ui';

const TOP = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { path: '/shop', label: 'Shop', icon: 'shop' },
  { path: '/settings', label: 'Settings', icon: 'settings' },
];
const PAGES = [
  { path: '/calls', label: 'Call Taking', icon: 'phone' },
  { path: '/stacks', label: 'Incident Stacks', icon: 'stacks' },
  { path: '/resources', label: 'Resources', icon: 'truck' },
  { path: '/ssp', label: 'SSP', icon: 'shield' },
  { path: '/hospitals', label: 'Hospitals', icon: 'hospital' },
  { path: '/buildings', label: 'Buildings', icon: 'building' },
  { path: '/map', label: 'Map', icon: 'map' },
];
const NAV = [...TOP, ...PAGES];
const SCREEN_VIEWS = [
  ...NAV.filter((n) => n.path !== '/settings').map((n) => ({ path: n.path, label: n.label })),
  ...STACKS.map((s) => ({ path: `/stacks/${s.key}`, label: `Call Stacks: ${s.label}` })),
];

function useRoute() {
  const get = () => window.location.hash.replace(/^#/, '') || '/dashboard';
  const [route, setRoute] = useState(get());
  useEffect(() => { const h = () => setRoute(get()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  return route;
}

function OperatorMenu({ g }: { g: any }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', down); window.addEventListener('keydown', key); return () => { window.removeEventListener('mousedown', down); window.removeEventListener('keydown', key); };
  }, [open]);
  const o = g.operator;
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="pill tbp op btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title={`${o.name}${o.shift ? ` · Desk ${o.shift.desk}` : ''}`}>
        {o.avatar ? <img className="op-av" src={o.avatar} alt="" /> : <Icon n="user" size={15} />} Operator {o.id} <span className="op-caret">▾</span></button>
      {open && (
        <div className="popover opmenu" role="menu">
          <div className="opm-head">{o.avatar ? <img className="op-av big" src={o.avatar} alt="" /> : <span className="op-av big ph"><Icon n="user" size={20} /></span>}<div><b>{o.name}</b><span>{o.role || 'Call Taker and Dispatcher'}{o.shift ? ` · Desk ${o.shift.desk}` : ''}</span></div></div>
          <button role="menuitem" className="pop-item" onClick={() => { setOpen(false); window.location.hash = '#/settings/account'; }}><span>Account</span><Icon n="user" size={15} /></button>
          <button role="menuitem" className="pop-item amber" onClick={() => { setOpen(false); window.dispatchEvent(new Event('vc-endshift')); }}><span>End Shift</span><Icon n="clock" size={15} /></button>
          <button role="menuitem" className="pop-item danger" onClick={() => { setOpen(false); window.dispatchEvent(new Event('vc-logout')); }}><span>Log Out</span><Icon n="lock" size={15} /></button>
        </div>
      )}
    </div>
  );
}

function ScreensMenu() {
  const [open, setOpen] = useState(false);
  const [displays, setDisplays] = useState<any[]>([]);
  const [target, setTarget] = useState('/map');
  useEffect(() => { if (open) window.api.listDisplays().then(setDisplays); }, [open]);
  return (
    <div className="menu-wrap">
      <button className="pill tbp btn" onClick={() => setOpen(!open)} title="Open a view on another screen"><Icon n="screens" size={15} /> Screens</button>
      {open && (
        <div className="popover">
          <div className="pop-title">Open a view in a new window</div>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {SCREEN_VIEWS.map((n) => <option key={n.path} value={n.path}>{n.label}</option>)}
          </select>
          {displays.map((d) => (
            <button key={d.id} className="pop-item" onClick={() => { window.api.openWindow(target, d.id); setOpen(false); }}>
              Open on {d.label}<span className="muted">{d.size}</span>
            </button>
          ))}
          <button className="pop-item" onClick={() => { window.api.openWindow(target, null); setOpen(false); }}>Open on this screen</button>
        </div>
      )}
    </div>
  );
}

const BANNER_ICON: Record<string, string> = { call: 'phone', call1: 'phone', callback: 'phone', target: 'clock', targetRisk: 'clock', catChange: 'up', catCritical: 'up', escalated: 'up', patientCritical: 'warn', backup: 'warn', sceneUnsafe: 'warn', criticalIncident: 'warn', dispatchDown: 'x', unassigned: 'warn', alertCancelled: 'ok', demand: 'info' };
const bannerIcon = (b: any) => (b.kind === 'catChange' && b.dir === 'down' ? 'down' : BANNER_ICON[b.kind] || 'info');

function Banners({ g }: { g: any }) {
  const now = Date.now();
  const emergencies = g.resources.filter((r: any) => r.status === 'CREW EMERGENCY' && !r.emergencyAck);
  const pinned = g.pinned || [];
  const shown = (g.banners || []).filter((b: any) => now - b.at < b.ttl).slice(-1);
  const dismiss = (e: React.MouseEvent, id: number) => { e.stopPropagation(); act({ type: 'BANNER_DISMISS', id }); };
  if (!emergencies.length && !shown.length && !pinned.length) return <div className="spacer" />;
  return (
    <div className="banners" aria-live="assertive">
      {emergencies.map((r: any) => (
        <div key={r.callsign} className="banner crew">
          <Icon n="warn" size={16} /><b>CREW EMERGENCY</b><span>{r.callsign}</span>
          <button className="ack" onClick={() => act({ type: 'RESOURCE_ACK_EMERGENCY', callsign: r.callsign })}>Acknowledge</button>
        </div>
      ))}
      {pinned.map((p: any) => (
        <div key={p.id} role="button" tabIndex={0} className={`banner pin ${p.kind} ${p.acked ? 'acked' : ''}`} onClick={() => { if (p.incidentId) openIncident(p.incidentId); }}>
          <Icon n={bannerIcon(p)} size={16} /><b>{p.title}</b>{p.text && <span>{p.text}</span>}
          {p.acked ? <em className="ackd">Acknowledged</em> : <button className="ack" onClick={(e) => { e.stopPropagation(); act({ type: 'PINNED_ACK', id: p.id }); }}>Acknowledge</button>}
        </div>
      ))}
      {shown.map((b: any) => (
        <div key={b.id} role="button" tabIndex={0} className={`banner note ${b.kind}`}
          onClick={() => { if (b.incidentId) openIncident(b.incidentId); act({ type: 'BANNER_DISMISS', id: b.id }); }}>
          <Icon n={bannerIcon(b)} size={b.kind === 'call1' ? 17 : 15} /><b>{b.title}</b>{b.text && <span>{b.text}</span>}
          <button className="bx" aria-label="Dismiss" onClick={(e) => dismiss(e, b.id)}><Icon n="x" size={12} /></button>
        </div>
      ))}
    </div>
  );
}

/** Plays alert sounds for new banners and repeats the alarm until a crew emergency is acknowledged. Mounted in main windows only. */
function SoundAlerts({ g }: { g: any }) {
  const seen = useRef<Set<number>>(new Set());
  const first = useRef(true);
  const n = notif(g);
  // New banners, toasts and pinned alerts: the most important sound plays and the rest stay quiet.
  useEffect(() => {
    const now = Date.now(); const fresh: { sound: string; vol: number }[] = [];
    const items = [...(g.banners || []).map((b: any) => [b, 'b']), ...(g.pinned || []).map((b: any) => [b, 'b']), ...(g.toasts || []).map((b: any) => [b, 't'])];
    for (const [b, type] of items) {
      if (seen.current.has(b.id)) continue;
      seen.current.add(b.id);
      if (first.current || now - b.at > 4000 || b.silent) continue;
      if (type === 't' && n.sounds.muteToasts) continue;
      const snd = n.events[b.kind]?.sound; if (!snd) continue;
      fresh.push({ sound: snd, vol: n.sounds.volume * (type === 't' ? n.sounds.toastVolume : n.sounds.bannerVolume) * (snd === 'emergency' || snd === 'critical' ? (n.sounds.emergencyVolume ?? 1) : 1) });
    }
    first.current = false;
    if (!fresh.length || !n.sounds.enabled || !isSoundLeader()) return;
    fresh.sort((a, b) => (SOUNDS[b.sound]?.rank || 0) - (SOUNDS[a.sound]?.rank || 0));
    playAlert(fresh[0].sound, fresh[0].vol);
  }, [g.banners, g.toasts, g.pinned]);
  // Emergency tones repeat until acknowledged. Critical ones repeat only if the player has chosen that.
  const crew = g.resources.some((r: any) => r.status === 'CREW EMERGENCY' && !r.emergencyAck);
  const loud = (g.pinned || []).filter((p: any) => !p.acked).map((p: any) => n.events[p.kind]?.sound).filter((x: string) => x === 'emergency' || (x === 'critical' && n.sounds.repeatCritical));
  const sig = loud.join(',') + (crew ? '|crew' : '');
  useEffect(() => {
    if (!n.sounds.enabled || (!crew && !loud.length)) return;
    const top = crew || loud.includes('emergency') ? 'emergency' : 'critical';
    const go = () => { if (isSoundLeader()) playAlert(crew ? (n.sounds.crewOn === false ? 'none' : n.sounds.crew) : top, n.sounds.volume * n.sounds.bannerVolume * (n.sounds.emergencyVolume ?? 1)); };
    const t0 = setTimeout(go, 3500); const t = setInterval(go, 4000);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [sig, n.sounds.enabled, n.sounds.crew, n.sounds.volume, n.sounds.bannerVolume, n.sounds.crewOn, n.sounds.repeatCritical]);
  return null;
}

const TOAST_ICON: Record<string, string> = { allocated: 'truck', stoodDown: 'x', transport: 'truck', clear: 'ok', update: 'doc', duplicate: 'list', location: 'pin', extraResource: 'truck', restored: 'ok', mealStart: 'clock', mealEnd: 'ok', catDown: 'down', transporting: 'truck', onScene: 'pin', targetMet: 'ok', closed: 'ok', callMissed: 'phone', shiftEnd: 'clock', vehicleService: 'warn', wrongDestination: 'warn', hospitalDivert: 'warn', hospitalDivertEnd: 'ok', sspAssigned: 'pin', sspCancelled: 'x', sspArrived: 'ok' };
const TOAST_TONE: Record<string, string> = { allocated: 'good', restored: 'good', mealEnd: 'good', mealStart: 'info', targetMet: 'good', clear: 'good', closed: 'good', stoodDown: 'warn', transport: 'warn', extraResource: 'warn', duplicate: 'warn', onScene: 'bad', callMissed: 'bad', catDown: 'info', update: 'info', location: 'info', transporting: 'info', wrongDestination: 'bad', hospitalDivert: 'warn', hospitalDivertEnd: 'good', sspAssigned: 'info', sspCancelled: 'warn', sspArrived: 'good' };

/** Less critical alerts, bottom right. Clicking one takes you to what it is about. */
function GameToasts({ g }: { g: any }) {
  useTicker();
  const now = Date.now();
  const list = (g.toasts || []).filter((t: any) => now - t.at < t.ttl);
  if (!list.length) return null;
  const MAPKIND = ['clear', 'mealStart', 'mealEnd'];
  const hint = (t: any) => MAPKIND.includes(t.kind) && t.callsign ? 'Click to show on the map' : t.incidentIds && t.incidentIds.length > 1 ? 'Click to open both incidents' : t.incidentId ? 'Click to open the incident' : '';
  const go = (t: any) => {
    if (MAPKIND.includes(t.kind) && t.callsign) {
      const r = g.resources.find((x: any) => x.callsign === t.callsign);
      if (r) { act({ type: 'MAP_FOCUS', id: r.callsign, lat: r.lat, lng: r.lng }); window.api.openWindow('/map', null); }
    } else if (t.incidentIds && t.incidentIds.length) t.incidentIds.forEach((id: string, i: number) => setTimeout(() => openIncident(id), i * 250));
    else if (t.incidentId) openIncident(t.incidentId);
    act({ type: 'TOAST_DISMISS', id: t.id });
  };
  return (
    <div className="gtoasts" aria-live="polite">
      {list.map((t: any) => {
        const h = hint(t), ev = EVENTS.find((e) => e.key === t.kind);
        return (
          <div key={t.id} role={h ? 'button' : undefined} tabIndex={0} className={`gtoast ${TOAST_TONE[t.kind] || 'info'} ${h ? 'click' : ''}`} onClick={() => h && go(t)}>
            <span className="gt-ico"><Icon n={TOAST_ICON[t.kind] || 'info'} size={16} /></span>
            <span className="gt-body"><b>{ev ? ev.label : 'Update'}</b><span>{t.text}</span>{h && <small>{h}</small>}</span>
            <button className="bx" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); act({ type: 'TOAST_DISMISS', id: t.id }); }}><Icon n="x" size={12} /></button>
            <i className="gt-bar" style={{ animationDuration: t.ttl + 'ms' }} />
          </div>
        );
      })}
    </div>
  );
}

/** Every notification is kept here so dismissed ones can be read again. */
const HIST_BANNER_BAD = ['call1', 'catCritical', 'backup', 'sceneUnsafe', 'criticalIncident', 'dispatchDown', 'unassigned', 'patientCritical', 'crew', 'escalated'];
function History({ g }: { g: any }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'banner' | 'toast'>('all');
  const list: any[] = g.notifLog || [];
  const shown = list.filter((n) => filter === 'all' || n.mode === filter);
  const tone = (n: any) => TOAST_TONE[n.kind] || (n.mode === 'banner' ? (HIST_BANNER_BAD.includes(n.kind) ? 'bad' : 'info') : 'info');
  const icon = (n: any) => TOAST_ICON[n.kind] || (n.mode === 'banner' ? 'warn' : 'info');
  const nb = list.filter((n) => n.mode === 'banner').length;
  return (<>
    <button className="pill tbp btn" title="Notification history" aria-label="Notification history" onClick={() => setOpen(true)}><Icon n="bell" size={15} />{list.length ? ` ${Math.min(list.length, 99)}` : ''}</button>
    {open && <Modal title="Notification history" sub={list.length ? `The last ${list.length} alerts, newest first.` : undefined} icon="info" wide onClose={() => setOpen(false)} footer={<>{list.length > 0 && <button className="btn danger" onClick={() => act({ type: 'NOTIF_CLEAR_ALL' })}><Icon n="trash" size={14} /> Clear all</button>}<button className="btn" onClick={() => setOpen(false)}>Close</button></>}>
      {list.length === 0 ? <p className="empty">Nothing yet. Alerts will be listed here as they happen.</p> : <>
        <div className="seg" role="group" aria-label="Filter notifications" style={{ marginBottom: 10 }}>
          {([['all', `All ${list.length}`], ['banner', `Banners ${nb}`], ['toast', `Toasts ${list.length - nb}`]] as const).map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
        <div className="nhist">{shown.map((n: any) => (
          <div key={n.id} className={`nh-item ${tone(n)}`}>
            <span className="nh-ico"><Icon n={icon(n)} size={15} /></span>
            <div className="nh-main">
              <div className="nh-top"><b>{n.label}</b><span className={`nh-mode ${n.mode}`}>{n.mode === 'banner' ? 'Banner' : 'Toast'}</span><span className="spacer" /><span className="mono muted nh-time">{new Date(n.at).toLocaleTimeString('en-GB', { timeZone: TZ() })}</span><button className="iconbtn nh-x" title="Clear this notification" aria-label="Clear this notification" onClick={() => act({ type: 'NOTIF_CLEAR', id: n.id })}><Icon n="x" size={13} /></button></div>
              {n.text && <div className="nh-text">{n.text}</div>}
            </div>
          </div>))}
          {shown.length === 0 && <p className="empty">No {filter === 'banner' ? 'banner' : 'toast'} alerts yet.</p>}
        </div>
      </>}
    </Modal>}
  </>);
}


export default function App() {
  const g = useGame();
  const acct = useAccount();
  const [guest, setGuestState] = useState(wantsGuest());
  const [signedOn, setSignedOn] = useState(false), [replay, setReplay] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false), [summary, setSummary] = useState<Summary | null>(null);
  const gRef = useRef<any>(null); gRef.current = g;
  // Keep the opening screen up for a moment so the module cards can finish (skipped under automated tests).
  const [bootMin, setBootMin] = useState(!!navigator.webdriver);
  useEffect(() => { if (bootMin) return; const t = setTimeout(() => setBootMin(true), 6200); return () => clearTimeout(t); }, []);
  useEffect(() => {
    const off = async () => { await act({ type: 'SIGN_OFF' }); setSignedOn(false); }, rep = () => setReplay(true);
    const out = async () => { await act({ type: 'SIGN_OFF' }); await accounts.logout(); setGuest(false); setGuestState(false); setSignedOn(false); window.location.hash = '#/dashboard'; };
    const endq = () => setConfirmEnd(true); window.addEventListener('vc-endshift', endq);
    window.addEventListener('vc-signoff', off); window.addEventListener('vc-onboarding', rep); window.addEventListener('vc-logout', out);
    return () => { window.removeEventListener('vc-endshift', endq); window.removeEventListener('vc-signoff', off); window.removeEventListener('vc-onboarding', rep); window.removeEventListener('vc-logout', out); };
  }, []);
  useEffect(() => { if (!acct && !guest) setSignedOn(false); }, [!!acct, guest]);
  const route = useRoute();
  useTicker();
  useEffect(() => { document.documentElement.classList.toggle('reduce-motion', !!g?.settings?.reduceMotion); }, [g?.settings?.reduceMotion]);
  useTheme(g?.settings);
  const started = useRef(false);
  useEffect(() => {
    if (!g || started.current) return; started.current = true;
    const u = userPrefs(g);
    const isMain = new URLSearchParams(window.location.search).get('main') === '1' || !!(window as any).__vcTest;
    if (!isMain) return;
    window.location.hash = '#' + ((u.rememberPage && u.lastPage) || u.landing);
    // With "restore previous session layout" off, each start begins from the default workspace.
    (async () => {
      if (!u.restoreSession) await act({ type: 'WORKSPACE_RESET' });
      if (g.settings.defaultWorkspace) await act({ type: 'WORKSPACE_RESTORE', id: g.settings.defaultWorkspace });
    })();
  }, [!!g]);
  const lastSaved = useRef('');
  useEffect(() => {
    if (!g || !route || route.startsWith('/incident/') || route.startsWith('/settings') || new URLSearchParams(window.location.search).get('main') !== '1') return;
    const u = userPrefs(g); const top = '/' + route.split('/')[1];
    if (u.rememberPage && u.lastPage !== top && lastSaved.current !== top) { lastSaved.current = top; act({ type: 'SETTINGS_SET', patch: { userPrefs: { ...(g.settings.userPrefs || {}), lastPage: top } } }); }
  }, [route, !!g]);
  // Call-taking keyboard shortcuts (Alt + letter), working on any page.
  useEffect(() => {
    const h = async (e: KeyboardEvent) => {
      const gs: any = getState(); if (!gs || !e.altKey || e.ctrlKey || e.metaKey) return;
      const u = userPrefs(gs); if (!u.shortcuts) return; const k = e.key.toLowerCase();
      if (k === u.keyAnswer) {
        const call = gs.calls.queue.filter((c: any) => c.state === 'ringing').sort((a: any, b: any) => a.createdAt - b.createdAt)[0];
        if (!call) return; e.preventDefault();
        await act({ type: 'CALL_ANSWER', id: call.id }); window.location.hash = '#/calls'; setTimeout(() => window.dispatchEvent(new CustomEvent('vc-open-call', { detail: call.id })), 150);
      } else if (k === u.keyOpen) {
        const call = gs.calls.queue.filter((c: any) => c.state === 'active').sort((a: any, b: any) => b.createdAt - a.createdAt)[0];
        if (!call) return; e.preventDefault(); window.location.hash = '#/calls'; setTimeout(() => window.dispatchEvent(new CustomEvent('vc-open-call', { detail: call.id })), 150);
      }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
  const isMainWin = new URLSearchParams(window.location.search).get('main') === '1' || !!(window as any).__vcTest;
  if (!g || (isMainWin && !bootMin)) return <Loading ready={!!g} />;
  const gateOpen = isMainWin && typeof (window as any).api?.account?.current === 'function' && accountsReady() && !acct && !guest && !(window as any).__vcNoAuth;
  if (isMainWin && typeof (window as any).api?.account?.current === 'function' && !accountsReady()) return <Loading ready={false} />;
  if (summary) return <ShiftSummaryScreen s={summary} onClose={() => { const a = (window as any).api; if (typeof a?.quitApp === 'function') a.quitApp(); else window.close(); }} />;
  if (gateOpen) return <Auth reduceMotion={!!g.settings?.reduceMotion} onDone={() => setGuestState(wantsGuest())} />;
  const flowOn = isMainWin && typeof (window as any).api?.account?.current === 'function' && !(window as any).__vcNoAuth;
  const pend = onboardPending();
  if (flowOn && (replay || (acct && pend && (pend === acct.id || pend === 'new')))) return <Onboarding g={g} acct={acct} replay={replay} onDone={() => { setOnboardPending(''); setReplay(false); setSignedOn(true); }} />;
  if (flowOn && !signedOn) return <ShiftSignOn g={g} expectedId={acct?.operatorId || g.operator.id} name={acct?.displayName || g.operator.name} reduceMotion={!!g.settings?.reduceMotion} onDone={() => setSignedOn(true)} />;

  const section = '/' + route.split('/')[1];
  if (section === '/incident') return <><IncidentWindow g={g} id={decodeURIComponent(route.split('/').slice(2).join('/'))} /><GameToasts g={g} /><Toaster /><FlowModals g={g} /></>;
  let page;
  switch (section) {
    case '/calls': page = <Calls g={g} />; break;
    case '/stacks': page = <Stacks g={g} route={route} />; break;
    case '/resources': page = <Resources g={g} />; break;
    case '/map': page = <MapPage g={g} />; break;
    case '/settings': page = <Settings g={g} route={route} />; break;
    case '/shop': page = <Shop g={g} route={route} />; break;
    case '/ssp': page = <Ssp g={g} />; break;
    case '/hospitals': page = <Hospitals g={g} />; break;
    case '/buildings': page = <Buildings g={g} />; break;
    default: page = <Dashboard g={g} />;
  }
  const h24 = g.settings.timeFormat === '24h';
  const up = userPrefs(g);
  const unallocated = g.incidents.filter((i: any) => i.status === 'UNALLOCATED' && !i.pending).length;
  const callsWaiting = (g.calls?.queue || []).filter((c: any) => c.state === 'ringing').length;
  const ringing = g.calls.queue.filter((c: any) => c.state === 'ringing').length;
  const t = simNow(g); const d = new Date(t);
  const dl = g.ssp?.demand || 1;
  const demand = [g.ssp?.levels?.[dl] || 'Low', dl >= 4 ? 'bad' : dl === 3 ? 'warn' : 'ok'];

  return (
    <div className="app">
      <header className="topbar">
        <div className="tb-row">
          <div className="brand"><img className="logo" src={logoUrl} alt="DispatchX CAD" /><div><b>DispatchX</b><small>CAD</small></div></div>
          <nav className="tb-nav">
            {TOP.map((n) => <a key={n.path} href={`#${n.path}`} className={section === n.path ? 'active' : ''}><Icon n={n.icon} size={16} />{n.label}</a>)}
          </nav>
          <span className="tb-sep" />
          {g.settings.screenSetup === 'multi' && <ScreensMenu />}
          <ServiceSwitch g={g} />
          <History g={g} />
          <Banners g={g} />
          <SoundAlerts g={g} />
          <span className="pill tbp credits" title="Credits"><Icon n="coins" size={15} /> {g.credits.toLocaleString('en-GB')}</span>
          <span className={`pill tbp ${demand[1]}`} title="How many incidents are waiting for a vehicle"><Icon n="gauge" size={15} /> Demand <b>{demand[0]}</b></span>
          <a href="#/stacks" className={`pill tbp ${unallocated ? demand[1] : "ok"}${unallocated >= 6 ? ' pulse-red' : ''}`} title={unallocated >= 6 ? 'Six or more incidents are waiting for a vehicle' : 'Incidents waiting for a vehicle'}><Icon n="siren" size={15} /> Unallocated <b>{unallocated}</b></a>
          <a href="#/calls" className={`pill tbp ${callsWaiting >= 3 ? 'bad pulse-red' : callsWaiting ? 'warn' : 'ok'}`} title={callsWaiting >= 3 ? 'Three or more calls are waiting to be answered' : 'Calls waiting to be answered'}><Icon n="phone" size={15} /> Calls Waiting <b>{callsWaiting}</b></a>
          <div className="clock"><b>{fmtClock(t, h24, up.timeDisplay === 'seconds')}</b><small>{fmtDate(t, up.dateFormat)}</small></div>
          <OperatorMenu g={g} />
        </div>
        <nav className="tb-row tb-pages">
          {PAGES.map((n) => (
            <a key={n.path} href={`#${n.path}`} className={section === n.path ? 'active' : ''}>
              <Icon n={n.icon} size={16} />{n.label}
              {n.path === '/calls' && ringing > 0 && <span className="badge">{ringing}</span>}
              {n.path === '/stacks' && unallocated > 0 && <span className="badge">{unallocated}</span>}
            </a>
          ))}
        </nav>
      </header>
      <main>{page}</main>
      {g.setup && g.setup.stage === 'station' && <PlaceMap key="st" g={g} free title="Place your first ambulance station" sub="Click the map where your station will be. You start with 1 SRV, 3 DCAs and 1 OTL, plus 30,000 credits." defaultName={`${g.region.name} Ambulance Station`} confirmLabel="Open station"
        summary={<><div className="kv"><span>Building</span><b>Ambulance Station (10 parking spaces)</b></div><div className="kv"><span>Starting fleet</span><b>1 SRV, 3 DCA, 1 OTL</b></div><div className="kv"><span>Starting credits</span><b>{g.credits.toLocaleString('en-GB')}</b></div></>}
        onConfirm={(lat: number, lng: number, name: string) => act({ type: 'SETUP_STATION', lat, lng, name })} onClose={() => {}} />}
      {g.setup && g.setup.stage === 'hospital' && <PlaceMap key="hs" g={g} free title="Build your first hospital" sub="Your first hospital is free. Click the map where it will be. It is a Standard Hospital with a few basic departments, and you can add more later in the Shop." defaultName={`${g.region.name} Hospital`} confirmLabel="Open hospital"
        summary={<><div className="kv"><span>Building</span><b>Standard Hospital</b></div><div className="kv"><span>Departments</span><b>A&E, Operating Theatres, Paediatrics</b></div><div className="kv"><span>Cost</span><b>Free</b></div></>}
        onConfirm={(lat: number, lng: number, name: string) => act({ type: 'SETUP_HOSPITAL', lat, lng, name })} onClose={() => {}} />}
      <GameToasts g={g} /><Toaster /><FlowModals g={g} /><UpdatePrompt main={isMainWin} />
      {confirmEnd && <Confirm title="End your shift?" sub="You will sign off and see your shift summary." body="Incidents and vehicles are saved as they are. When you have read your summary, you can close the application." action="End shift" onClose={() => setConfirmEnd(false)} onDone={async () => { setConfirmEnd(false); const sm = buildSummary(gRef.current); await act({ type: 'SIGN_OFF' }); setSummary(sm); }} />}
    </div>
  );
}
