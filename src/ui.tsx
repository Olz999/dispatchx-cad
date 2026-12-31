import CATALOG from './shared/catalog.json';
import { CAT_COLOURS, catName } from './themes';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { act, getState, mmss } from './store';
/** A browser confirm that the player can switch off in User Preferences. */
export const ask = (msg: string) => (getState() as any)?.settings?.userPrefs?.confirmPrompts === false ? true : window.confirm(msg);

// ---------- status groups ----------
export const FREE = new Set(['AT POST', 'TO POST', 'CLEAR', 'AVAILABLE']);
export const BUSY = new Set(['ALLOCATED', 'MOBILE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL', 'HANDOVER', 'AT CUSTODY', 'BOOKING IN']);
export const canDrag = (status: string) => FREE.has(status) || BUSY.has(status) || status === 'OOS AVAILABLE';
/** Status text as shown to the player. A meal break counts down: X30, X29, X28... */
export const statusText = (r: any, now: number) => r.status === 'MEAL BREAK' ? `MEAL BREAK (X${Math.max(0, Math.ceil((r.breakUntil - now) / 60000))})` : (r.status === 'OOS AVAILABLE' || r.status === 'OOS UNAVAILABLE') && r.oosReason ? `${r.status} - ${r.oosReason}` : r.status;
/** CSS class for a resource row, following the agreed status colours. */
export const statusClass = (r: any, inc: any) => {
  if (inc && BUSY.has(r.status)) return `cat-${inc.category}${r.status === 'ALLOCATED' ? ' allocpulse' : ''}`;
  return { 'AVAILABLE': 'st-clear', 'CLEAR': 'st-clear', 'TO POST': 'st-topost', 'AT POST': 'st-atpost', 'MEAL BREAK': 'st-meal', 'OOS AVAILABLE': 'st-oosa', 'OOS UNAVAILABLE': 'st-oosu', 'END OF SHIFT': 'st-eos', 'CREW EMERGENCY': 'st-crew' }[r.status as string] || 'st-atpost';
};
/** Map marker colours: [background, text] */
export const markerColours = (r: any, inc: any, cat: string[]): [string, string] => {
  if (inc && BUSY.has(r.status)) return [cat[inc.category], '#fff'];
  const m: any = { 'AVAILABLE': ['#7dd3fc', '#06283d'], 'CLEAR': ['#7dd3fc', '#06283d'], 'TO POST': ['#ffdd00', '#332b00'], 'AT POST': ['#fdf6c3', '#3b3300'], 'MEAL BREAK': ['#000', '#fff'], 'OOS AVAILABLE': ['#000', '#4ade80'], 'OOS UNAVAILABLE': ['#000', '#fff'], 'END OF SHIFT': ['#fbcfe8', '#500724'], 'CREW EMERGENCY': ['#dc2626', '#fff'] };
  return m[r.status] || ['#fdf6c3', '#3b3300'];
};
export const STAND_DOWN_REASONS = ['Stood down by dispatcher', 'No longer required', 'False alarm / good intent', 'Duplicate incident', 'Reallocated to higher priority', 'Cancelled by caller', 'Other'];
const CLOSING = new Set(['No longer required', 'False alarm / good intent', 'Duplicate incident', 'Cancelled by caller']);
export const statusLabel = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bOos\b/g, 'OOS').replace(/\bRtc\b/g, 'RTC');
export const TYPE_NAME: any = { DCA: 'Double Crewed Ambulance (DCA)', SRV: 'Single Response Vehicle (SRV)', OTL: 'Operational Team Leader (OTL)' };
for (const v of CATALOG.vehicles as any[]) if (v.service === 'fire' || v.service === 'police') TYPE_NAME[v.code] = `${v.name} (${v.code})`;

// ---------- icons ----------
const P: any = {
  ok: <path d="M20 6 9 17l-5-5" />, info: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>,
  warn: <><path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z" /><path d="M12 9v4M12 17h.01" /></>,
  error: <><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6M9 9l6 6" /></>,
  truck: <><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.7a1 1 0 0 0-.2-.6l-3.3-4.4a1 1 0 0 0-.8-.4H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></>,
  shield: <><path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1Z" /><path d="M12 8v4M12 16h.01" /></>,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
  lock: <><rect width="18" height="11" x="3" y="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  up: <path d="m5 12 7-7 7 7M12 19V5" />, down: <path d="m19 12-7 7-7-7M12 5v14" />,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  info2: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>,
  list: <><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />,
  dashboard: <><rect width="7" height="9" x="3" y="3" rx="1" /><rect width="7" height="5" x="14" y="3" rx="1" /><rect width="7" height="9" x="14" y="12" rx="1" /><rect width="7" height="5" x="3" y="16" rx="1" /></>,
  shop: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18M16 10a4 4 0 0 1-8 0" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>,
  screens: <><rect width="20" height="14" x="2" y="3" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></>,
  stacks: <><path d="m12 2 10 5-10 5L2 7Z" /><path d="m2 12 10 5 10-5M2 17l10 5 10-5" /></>,
  hospital: <><path d="M12 6v4M10 8h4" /><path d="M14 22v-4a2 2 0 0 0-4 0v4" /><path d="M18 10h2a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2" /><path d="M18 22V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v18" /></>,
  building: <><rect width="16" height="20" x="4" y="2" rx="2" /><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" /></>,
  map: <><path d="M14.1 4.6 9 2 3 5v16l6-3 5.1 2.6L21 18V2Z" /><path d="M9 2v16M15 6v16" /></>,
  user: <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  coins: <><circle cx="8" cy="8" r="6" /><path d="M18.1 10.4A6 6 0 1 1 10.4 18.1M7 6h1v4M16.7 13.8l.7.7-2.9 2.9" /></>,
  siren: <><path d="M7 18v-6a5 5 0 1 1 10 0v6M5 21a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v1H5ZM21 12h1M18.5 4.5 18 5M2 12h1M12 2v1M4.9 4.9l.7.7" /></>,
  car: <><path d="M5 17h14v-5l-2-5H7l-2 5Z" /><circle cx="8" cy="17" r="1.5" /><circle cx="16" cy="17" r="1.5" /><path d="M5 12h14" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  cross: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" />,
  heart: <path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.7 0-3 .8-4.5 2.5C10.5 3.8 9.2 3 7.5 3A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" />,
  pulse: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  mountain: <path d="m8 3 4 8 5-5 5 15H2Z" />,
  radio: <><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5M19.1 4.9C23 8.8 23 15.1 19.1 19" /><circle cx="12" cy="12" r="2" /></>,
  warehouse: <><path d="M22 8.4V21H2V8.4L12 3Z" /><path d="M6 21v-8h12v8M6 17h12" /></>,
  plane: <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2l-1.1 1.1 6.3 3.3-3.4 3.4-2.9-.5-1 1 3.6 1.8 1.8 3.6 1-1-.5-2.9 3.4-3.4 3.3 6.3Z" />,
  wrench: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9Z" />,
  droplet: <path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7Z" />,
  fuel: <><path d="M3 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18M3 22h12M15 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3" /><path d="M6 8h6" /></>,
  parking: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 17V7h4a3 3 0 0 1 0 6H9" /></>,
  star: <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  trash: <><path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  gauge: <><path d="m12 14 4-4" /><path d="M3.3 19a10 10 0 1 1 17.4 0" /></>,
  flame: <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.4 1-3a2.5 2.5 0 0 0 2.5 2.5Z" />,
  brain: <><path d="M12 5a3 3 0 1 0-5.9.8A4 4 0 0 0 4 12a4 4 0 0 0 2.5 3.7A3 3 0 0 0 12 17Z" /><path d="M12 5a3 3 0 1 1 5.9.8A4 4 0 0 1 20 12a4 4 0 0 1-2.5 3.7A3 3 0 0 1 12 17" /><path d="M12 5v12" /></>,
  baby: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  box: <><path d="M21 8 12 3 3 8v8l9 5 9-5Z" /><path d="m3 8 9 5 9-5M12 13v8" /></>,
  doc: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8" /></>,
};
export const Icon = ({ n, size = 18 }: { n: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{P[n]}</svg>
);

// ---------- toasts ----------
type Toast = { id: number; kind: 'ok' | 'info' | 'warn' | 'error'; text: string };
let toasts: Toast[] = []; let tid = 1; const tsubs = new Set<() => void>();
const temit = () => tsubs.forEach((f) => f());
export function toast(kind: Toast['kind'], text: string) {
  const id = tid++; toasts = [...toasts, { id, kind, text }].slice(-4); temit();
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); temit(); }, kind === 'error' ? 6000 : 4200);
}
export function Toaster() {
  const list = useSyncExternalStore((cb) => { tsubs.add(cb); return () => tsubs.delete(cb); }, () => toasts);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}><span className="toast-ico"><Icon n={t.kind} size={16} /></span><span>{t.text}</span></div>
      ))}
    </div>
  );
}

// ---------- modal ----------
export function Modal({ title, sub, icon, tone = 'info', children, onClose, footer, wide }: any) {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={wide ? 'modal wide' : 'modal'} role="dialog" aria-modal="true" aria-label={title}>
        <button className="modal-x" onClick={onClose} aria-label="Close"><Icon n="x" size={16} /></button>
        <h2 className={`modal-h ${tone}`}><Icon n={icon || 'info'} size={20} /> {title}</h2>
        {sub && <p className="modal-sub">{sub}</p>}
        {children}
        <div className="modal-foot">{footer}</div>
      </div>
    </div>
  );
}

// ---------- allocation flow ----------
type Flow = { step: 'standdown' | 'confirm'; cs: string; incId: string; fromStandDown?: boolean; oos?: boolean } | null;
let flow: Flow = null; const fsubs = new Set<() => void>();
const setFlow = (f: Flow) => { flow = f; fsubs.forEach((x) => x()); };

/** Entry point for every way of allocating (map drag, Resources to Call Stacks, incident window). */
export function requestAllocate(cs: string, incId: string) {
  const g = getState(); if (!g) return;
  const r = g.resources.find((x: any) => x.callsign === cs), inc = g.incidents.find((i: any) => i.id === incId);
  if (!r || !inc) return;
  if (inc.status === 'CLEARED') return toast('error', `Incident ${incId} is closed.`);
  if (r.status === 'MEAL BREAK') return toast('warn', `${cs} is on a meal break. Recall the crew from the break first.`);
  if (['OOS UNAVAILABLE', 'END OF SHIFT', 'CREW EMERGENCY'].includes(r.status)) return toast('error', `${cs} cannot be allocated while ${r.status.toLowerCase()}.`);
  if (r.incidentId === incId) return toast('info', `${cs} is already allocated to this incident.`);
  if (BUSY.has(r.status)) setFlow({ step: 'standdown', cs, incId });
  else if (FREE.has(r.status)) {
    if (g.settings?.dispatch?.confirmAllocate === false) {
      act({ type: 'ALLOCATE', incidentId: incId, callsigns: [cs] }).then((res: any) => toast(res.ok ? 'ok' : 'error', res.ok ? `${cs} allocated to ${incId}.` : res.error || 'That vehicle could not be allocated.'));
    } else setFlow({ step: 'confirm', cs, incId });
  }
  else if (r.status === 'OOS AVAILABLE') setFlow({ step: 'confirm', cs, incId, oos: true });
  else toast('error', `${cs} cannot be allocated right now.`);
}
export const requestStandDown = (cs: string) => setFlow({ step: 'standdown', cs, incId: '' });

function ResourceChip({ r }: { r: any }) {
  const g = getState();
  return (
    <div className="chiprow"><span className={`sdot ${FREE.has(r.status) ? 'free' : 'busy'}`} /><b className="mono">{r.callsign}</b>
      <span className="muted small">{TYPE_NAME[r.type]}</span><span className="spacer" /><span className="tag grey">{statusLabel(statusText(r, g ? g.clock.sim : 0))}</span></div>
  );
}

function StandDownModal({ g, f }: { g: any; f: NonNullable<Flow> }) {
  const r = g.resources.find((x: any) => x.callsign === f.cs);
  const from = r && g.incidents.find((i: any) => i.id === r.incidentId);
  const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  if (!r) return null;
  const closing = CLOSING.has(reason);
  const patient = r.status === 'TRANSPORTING';
  const hosp = from?.hospital || r.hospitalName || 'hospital';
  const submit = async () => {
    if (!reason || busy) return; setBusy(true);
    const res = await act({ type: 'STAND_DOWN', callsign: f.cs, reason });
    setBusy(false);
    if (!res.ok) { toast('error', res.error || 'Could not stand down.'); setFlow(null); return; }
    toast('ok', `${f.cs} stood down: ${reason}.`);
    setFlow(f.incId ? { step: 'confirm', cs: f.cs, incId: f.incId, fromStandDown: true } : null);
  };
  return (
    <Modal title="Stand Down Resource" icon="shield" tone="warn" onClose={() => setFlow(null)}
      sub={`Release ${f.cs}${from ? ' from ' + from.id : ''} and return to available`}
      footer={<><button className="btn" onClick={() => setFlow(null)}>Cancel</button><button className="btn primary" disabled={!reason || busy} onClick={submit}>{busy ? 'Standing down…' : patient ? 'Stand Down Anyway' : f.incId ? 'Stand Down & Continue' : 'Stand Down'}</button></>}>
      <ResourceChip r={r} />
      <label className="fl">Reason <span className="req">*</span>
        <select value={reason} autoFocus onChange={(e) => setReason(e.target.value)}>
          <option value="">Select a reason…</option>{STAND_DOWN_REASONS.map((x) => <option key={x}>{x}</option>)}
        </select></label>
      {patient && <div className="warnbox danger"><Icon n="warn" size={16} /><span><b>{f.cs} is carrying a patient to {hosp}.</b> If you stand it down, the patient will not be delivered and the vehicle will drive back to post with them on board.</span></div>}
      <div className="warnbox"><Icon n="warn" size={16} />
        <span>The resource will be returned to available and released from this incident. {!reason ? 'The incident will remain open unless all resources are stood down.' : closing ? 'If this is the only vehicle on the incident, the incident will be closed.' : 'The incident stays open and returns to the Unallocated stack if no vehicles remain.'}{f.incId ? ' You will be asked to confirm the new allocation next.' : ''}</span></div>
    </Modal>
  );
}

function ConfirmModal({ g, f }: { g: any; f: NonNullable<Flow> }) {
  const r = g.resources.find((x: any) => x.callsign === f.cs), inc = g.incidents.find((i: any) => i.id === f.incId);
  const [eta, setEta] = useState<any>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; window.api.eta(f.incId).then((l: any[]) => { if (live) setEta(l.find((e) => e.callsign === f.cs) || null); }); return () => { live = false; }; }, [f.cs, f.incId]);
  const go = async () => {
    if (busy) return; setBusy(true);
    const res = await act({ type: 'ALLOCATE', incidentId: f.incId, callsigns: [f.cs] });
    setBusy(false); setFlow(null);
    toast(res.ok ? 'ok' : 'error', res.ok ? `${f.cs} allocated to ${f.incId}.` : res.error || 'That vehicle could not be allocated.');
  };
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Enter') go(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); });
  if (!r || !inc) return null;
  return (
    <Modal title="Confirm Allocation" icon="truck" tone="ok" onClose={() => setFlow(null)}
      sub={f.fromStandDown ? `${f.cs} is now available. Send it to this incident?` : `Allocate ${f.cs} to this incident?`}
      footer={<><button className="btn" onClick={() => setFlow(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={go}>Allocate {f.cs}</button></>}>
      <ResourceChip r={r} />
      {f.oos && <div className="warnbox"><Icon n="warn" size={16} /><span>{f.cs} is out of service. Allocating it brings it back into service for this job.</span></div>}
      <div className="arrow">↓</div>
      <div className="incbox" style={{ borderLeftColor: CAT_COLOURS[inc.category] }}>
        <div className="row between"><b className="mono">{inc.id}</b><span className={`tag cat${inc.category}`}>{catName(inc.category)}</span></div>
        <div>{inc.location}</div><div className="muted small">{inc.complaint}</div>
      </div>
      {eta && <div className="etabox"><Icon n="clock" size={15} /> Estimated arrival <b className="mono">{mmss(eta.etaSec)}</b><span className="muted">· {eta.roadM != null ? `${(eta.roadM / 1609.34).toFixed(1)} mi by road` : `${(eta.distM / 1609.34).toFixed(1)} mi direct`}</span></div>}
    </Modal>
  );
}

export function FlowModals({ g }: { g: any }) {
  const f = useSyncExternalStore((cb) => { fsubs.add(cb); return () => fsubs.delete(cb); }, () => flow);
  if (!f || !g) return null;
  return f.step === 'standdown' ? <StandDownModal key={'s' + f.cs} g={g} f={f} /> : <ConfirmModal key={'c' + f.cs + f.incId} g={g} f={f} />;
}

export const openIncident = (id: string) => window.api.openWindow('/incident/' + encodeURIComponent(id), null);

/** The status colours as a legend (matches markerColours). */
export const STATUS_KEY: [string, string][] = [
  ['AVAILABLE / CLEAR', '#7dd3fc'], ['AT POST', '#fdf6c3'], ['TO POST', '#ffdd00'], ['ALLOCATED to HANDOVER (category colour)', 'linear-gradient(90deg,#7c3aed,#dc2626,#f97316,#eab308)'],
  ['MEAL BREAK', '#000'], ['OOS AVAILABLE', '#166534'], ['OOS UNAVAILABLE', '#374151'], ['END OF SHIFT', '#fbcfe8'], ['CREW EMERGENCY', '#dc2626'],
];
