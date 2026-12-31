import { useState } from 'react';
import { act, TZ } from './store';
import { Modal, toast, BUSY, requestStandDown } from './ui';

const TILES: [string, string, string][] = [
  ['AVAILABLE', '#06b6d4', 'Ready for a new task. The resource enters this state when they clear from a job, clear from a hospital or first book on at the start of their shift.'],
  ['ALLOCATED', '#6b7280', 'Set automatically when a resource is allocated to an incident. The crew has not acknowledged yet.'],
  ['MOBILE', '#6b7280', 'Set automatically when the crew acknowledges and drives to the incident.'],
  ['AT SCENE', '#6b7280', 'Set automatically when the resource arrives at the incident.'],
  ['TRANSPORTING', '#6b7280', 'Set automatically when the resource leaves scene with a patient for hospital.'],
  ['AT HOSPITAL', '#6b7280', 'Set automatically when the resource arrives at hospital.'],
  ['HANDOVER', '#6b7280', 'Set automatically after the arrival time at hospital, while the patient is handed over.'],
  ['AT CUSTODY', '#6b7280', 'Police only. Set automatically when the vehicle arrives at a Custody Suite. It waits here if the suite has no free cell.'],
  ['BOOKING IN', '#6b7280', 'Police only. Set automatically while the prisoner is booked in to a cell.'],
  ['TO POST', '#ffdd00', 'Sends the resource to a standby post. You will choose which post next.'],
  ['AT POST', '#fdf6c3', 'The resource is waiting at a post. Choose this to return a resource to service from out of service, or to end a meal break.'],
  ['MEAL BREAK', '#111827', 'The crew take a 30 minute meal break. They are not available until it ends, or you recall them.'],
  ['OOS AVAILABLE', '#000', 'Out of service but can still be sent in an emergency.'],
  ['OOS UNAVAILABLE', '#000', 'Out of service. Cannot be allocated to anything.'],
  ['END OF SHIFT', '#fbcfe8', 'The crew has finished their shift and is not available.'],
  ['CREW EMERGENCY', '#dc2626', 'The crew needs urgent help. Raises an alarm and removes the resource from any incident. Choose Available to mark the emergency as resolved.'],
];
export const OOS_REASONS: Record<string, string[]> = {
  'OOS AVAILABLE': ['Refuelling', 'Facilities', 'Paperwork', 'Meeting', 'Cleaning', 'Manager On-Call', 'Other'],
  'OOS UNAVAILABLE': ['Refuelling', 'Facilities', 'Paperwork', 'Meeting', 'Cleaning', 'Breakdown', 'RTC', 'Equipment Fault', 'Contaminated', 'Welfare', 'Manager On-Call', 'Other'],
};
const dot = (c: string) => <i style={{ width: 9, height: 9, borderRadius: '50%', background: c, display: 'inline-block', border: '1px solid rgba(0,0,0,.25)', flex: 'none' }} />;

// What the engine allows from each status (kept in step with Engine.setStatus). 'CLEAR' is reached only from a crew emergency.
const ALLOW: Record<string, string[]> = {
  'AT POST': ['TO POST', 'AVAILABLE', 'MEAL BREAK', 'OOS AVAILABLE', 'OOS UNAVAILABLE', 'END OF SHIFT', 'CREW EMERGENCY'],
  'TO POST': ['TO POST', 'AVAILABLE', 'CREW EMERGENCY'],
  'CLEAR': ['TO POST', 'AVAILABLE', 'MEAL BREAK', 'CREW EMERGENCY'],
  'AVAILABLE': ['TO POST', 'MEAL BREAK', 'CREW EMERGENCY'],
  'OOS AVAILABLE': ['OOS UNAVAILABLE', 'AT POST'], 'OOS UNAVAILABLE': ['OOS AVAILABLE', 'AT POST'],
  'END OF SHIFT': ['AVAILABLE'],
};
const miles = (a: any, b: any) => {
  const R = 6371000, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return (2 * R * Math.asin(Math.sqrt(h))) / 1609.34;
};

const hm = (t: number) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t));

export function StatusModal({ g, callsign, onClose }: { g: any; callsign: string; onClose: () => void }) {
  const r = g.resources.find((x: any) => x.callsign === callsign);
  const [pick, setPick] = useState<string>(r?.status || '');
  const [posts, setPosts] = useState(false);
  const [post, setPost] = useState(r?.status === 'TO POST' ? r.dest?.stationId || '' : '');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  if (!r) return null;
  const busyNow = BUSY.has(r.status);
  const enabled = (t: string) => {
    if (t === r.status) return true;
    if (busyNow) return t === 'CREW EMERGENCY';
    if (r.status === 'MEAL BREAK') return t === 'AVAILABLE';
    if (r.status === 'CREW EMERGENCY') return t === 'AVAILABLE';
    return (ALLOW[r.status] || []).includes(t);
  };
  const label = (t: string) => (t === 'MEAL BREAK' ? (r.status === 'MEAL BREAK' ? `MEAL BREAK (X${Math.max(0, Math.ceil(((r.breakUntil || 0) - (g.clock.sim)) / 60000))})` : 'MEAL BREAK (X30)') : t);
  const desc = TILES.find((t) => t[0] === pick)?.[2] || '';
  const changed = pick !== r.status;
  const send = async (to: string, stationId?: string) => {
    setBusy(true);
    let a: any = { type: 'RESOURCE_STATUS', callsign, to, stationId, reason: OOS_REASONS[to] ? reason : '' };
    if (r.status === 'MEAL BREAK') a = { type: 'RESOURCE_STATUS', callsign, to: 'RECALL' };
    const res = await act(a); setBusy(false);
    if (!res.ok) { toast('error', res.error || 'That change is not allowed.'); return; }
    toast('ok', `${callsign} is now ${to}.`); onClose();
  };
  const needReason = !!OOS_REASONS[pick] && changed;
  const shift = async (mode: string, minutes = 0) => {
    setBusy(true); const res = await act({ type: 'RESOURCE_SHIFT', callsign, mode, minutes }); setBusy(false);
    if (!res.ok) { toast('error', res.error || 'That change is not allowed.'); return; }
    toast('ok', mode === 'extend' ? `${callsign} shift extended.` : mode === 'end' ? `${callsign} shift ending. The crew will sign off when free.` : `${callsign} crew signed on.`);
  };
  const apply = () => { if (!changed && pick !== 'TO POST') return onClose(); if (needReason && !reason) return; if (pick === 'TO POST') { setPosts(true); return; } send(pick); };

  if (posts) {
    const list = [...g.stations].filter((x: any) => (x.service || 'ambulance') === (r.service || 'ambulance')).map((s: any) => ({ ...s, mi: miles(r, s) })).sort((a: any, b: any) => a.mi - b.mi);
    return (
      <Modal title={`Send ${callsign} to Post`} sub={`Select a standby destination for this ${(r.service || 'ambulance') === 'fire' ? 'appliance' : 'ambulance'}`} icon="pin" wide onClose={onClose}
        footer={<><button className="btn" onClick={() => setPosts(false)}>Back</button><button className="btn primary" disabled={!post || busy} onClick={() => send('TO POST', post)}>Confirm</button></>}>
        <div className="postlist">
          {list.length === 0 && <p className="empty">There are no posts to send this vehicle to.</p>}
          {list.map((s: any, i: number) => (
            <button key={s.id} className={'postrow' + (post === s.id ? ' on' : '')} onClick={() => setPost(s.id)} onDoubleClick={() => send('TO POST', s.id)}>
              <span><b>{s.name}</b>{i === 0 && <span className="recbadge">NEAREST</span>}</span><span className="mono small">~{s.mi.toFixed(1)} mi</span>
            </button>))}
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Change Resource Status" sub={`${callsign} — currently ${r.status === 'MEAL BREAK' ? label('MEAL BREAK') : r.status.charAt(0) + r.status.slice(1).toLowerCase()}`} icon="truck" wide onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || (changed && !enabled(pick)) || (needReason && !reason)} onClick={apply}>Apply</button></>}>
      <div className="statgrid">
        {TILES.map(([t, c]) => (
          <button key={t} className={'stattile' + (pick === t ? ' on' : '') + (!enabled(t) ? ' off' : '')} disabled={!enabled(t)} onClick={() => { setPick(t); setReason(''); }} onDoubleClick={() => { if (OOS_REASONS[t]) return; if (enabled(t) && (t !== r.status || t === 'TO POST')) { setPick(t); if (t === 'TO POST') setPosts(true); else send(t); } }}>
            {dot(c)}<span>{label(t).replace('OOS AVAILABLE', 'OOS (AVAILABLE)').replace('OOS UNAVAILABLE', 'OOS (UNAVAILABLE)')}</span>
          </button>))}
      </div>
      {needReason && <div className="field" style={{ marginTop: 12 }}><label className="lbl" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.05em', color: 'var(--muted)' }}>REASON</label>
        <select value={reason} onChange={(ev) => setReason(ev.target.value)} style={{ width: '100%', marginTop: 4 }}><option value="">Select a reason…</option>{OOS_REASONS[pick].map((x) => <option key={x}>{x}</option>)}</select></div>}
      {busyNow && <button className="btn danger standbtn" onClick={() => { onClose(); requestStandDown(callsign); }}>Stand down this resource…</button>}
      {g.settings.shiftsEnabled !== false && r.shiftEnd ? (
        <div className="shiftbox">
          <div className="shifthead"><b>SHIFT</b><span>{r.status === 'END OF SHIFT' ? `Off duty. Next shift ${hm(r.shiftStart)} to ${hm(r.shiftEnd)}` : `${hm(r.shiftStart)} to ${hm(r.shiftEnd)}${r.shiftOver ? ' (changed)' : ''}`}</span></div>
          <div className="shiftacts">
            {r.status === 'END OF SHIFT'
              ? <button className="btn small" disabled={busy} onClick={() => shift('start')}>Start a new shift now</button>
              : <>{[30, 60, 120, 240].map((m) => <button key={m} className="btn small" disabled={busy || r.status === 'CREW EMERGENCY'} onClick={() => shift('extend', m)}>Extend {m >= 60 ? m / 60 + 'h' : m + 'm'}</button>)}
                <button className="btn small danger" disabled={busy || r.status === 'CREW EMERGENCY'} onClick={() => shift('end')}>End shift now</button></>}
          </div>
        </div>) : null}
      <div className="statdesc">{desc}{!enabled(pick) ? ' (Not available as a manual change.)' : ''}</div>
    </Modal>
  );
}
