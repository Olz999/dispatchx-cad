import { CAT_COLOURS, catName, catShort } from '../themes';
import { useEffect, useState } from 'react';
import { act, simNow, useTicker, mmss, hhmmss, fmtClock, TZ, getState } from '../store';
import { TransportPanel } from '../TransportFlow';
import { CustodyPanel } from '../CustodyFlow';
import { Icon, openIncident, requestAllocate, requestStandDown, statusLabel, statusText, TYPE_NAME, canDrag, Modal, toast } from '../ui';

const CATC = CAT_COLOURS;
const REQUIRED: any = { 1: 2, 2: 1, 3: 1, 4: 1, 5: 1, 6: 0 };
const TABS = [['details', 'Incident Details'], ['dispatch', 'Dispatch'], ['manage', 'Incident Management']] as const;

const Row = ({ k, v }: { k: string; v: any }) => <div className="kv"><span>{k}</span><b>{v || '—'}</b></div>;
const Card = ({ icon, title, right, children, className = '' }: any) => (
  <section className={`iw-card ${className}`}><header><Icon n={icon} size={14} /> {title}{right && <span className="spacer" />}{right}</header><div className="iw-body">{children}</div></section>
);

function splitAddress(loc: string) {
  const parts = (loc || '').split(',').map((x) => x.trim()).filter(Boolean);
  const pc = /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i;
  const postcode = parts.length && pc.test(parts[parts.length - 1]) ? parts.pop() : '';
  return { street: parts[0] || '', town: parts[1] || '', postcode };
}
const FLAG_HOT = ['Persons Reported', 'Gas Cylinders', 'Chemicals', 'Electric Vehicle', 'Fuel Leak', 'Gas Leak', 'Smoke in Stairwell', 'Awaiting Essential Vehicle', 'Custody Decision Required', 'Police Van Required', 'Scene Unsafe', 'Weapons or Violence', 'Police Assistance Required', 'Fire Service Assistance Required', 'Access Difficult', 'Caller Unable to Access Patient', 'Multiple Casualties'];
const FLAG_CLIN = ['Unconscious', 'Not Breathing Normally', 'Abnormal Breathing', 'Condition Unknown', 'Clinical Update Received', 'Pregnant', 'Neonatal', 'Infant'];
function Flags({ list }: { list: string[] }) {
  if (!list || !list.length) return null;
  return (
    <div className="flagbar"><small>CAD MODIFIERS</small>
      {list.map((f) => <span key={f} className={'flag ' + (FLAG_HOT.includes(f) ? 'hot' : FLAG_CLIN.includes(f) ? 'clin' : '')}>{FLAG_HOT.includes(f) && <Icon n="warn" size={12} />}{f}</span>)}
    </div>
  );
}
const ageGroup = (a?: number) => a == null ? '' : a < 1 ? 'Infant' : a < 16 ? 'Child' : a < 65 ? 'Adult' : 'Elderly';

function Details({ inc }: any) {
  const ad = splitAddress(inc.location);
  const d = inc.details || {}, fire = inc.service !== 'ambulance';
  const [tr, setTr] = useState(false);
  return (
    <div className="iw-grid3">
      <Card icon="info2" title="Incident">
        <Row k="Status" v={inc.status} /><Row k="Created" v={new Date(inc.createdAt).toLocaleString('en-GB', { timeZone: TZ(), weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })} />
        <Row k="When It Happened" v={d.when || "Just now"} />{fire ? <>{inc.service === 'fire' && <Row k="Persons Reported" v={inc.personsReported ? 'Yes' : 'No'} />}{inc.slotStart && <Row k="Booked Slot" v={`${new Date(inc.slotStart).toLocaleTimeString('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' })} to ${new Date(inc.slotEnd).toLocaleTimeString('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' })}`} />}<Row k="Linked Incident" v={inc.linkedId || ''} /></> : <><Row k="People Involved" v={d.people ?? (inc.patient ? 1 : '')} /><Row k="Patients" v={d.patients ?? (inc.patient ? 1 : '')} /><Row k="Age Group" v={d.ageGroup || ageGroup(inc.patient?.age)} /></>}
      </Card>
      <Card icon="pin" title="Location">
        <Row k="Building" v="" /><Row k="Street" v={ad.street} /><Row k="Town/City" v={ad.town} /><Row k="Postcode" v={ad.postcode} /><Row k="Landmark" v="" /><Row k="Access Info" v="" />
      </Card>
      <Card icon="phone" title="Caller">
        <Row k="Name" v={d.callerName || ""} /><Row k="Telephone" v={inc.callerNumber} /><Row k="Caller Type" v={d.callerType || ""} />
      </Card>
      <Card icon="doc" title="Incident Information" className="span1">
        <Row k="Call Type" v={d.callType || inc.complaint} /><Row k="Description" v={d.description || inc.complaint} />{!fire && <Row k="Patient" v={inc.patient ? `${inc.patient.name}, ${inc.patient.age}` : ''} />}<Row k="Hazards/Risks" v={d.hazards || ""} /><Row k="Triage" v={d.disposition ? `${d.disposition.code} · ${d.disposition.label}` : ""} /><Row k="Modifiers" v={(d.flags || []).join(', ')} />
        <div className="kv"><span>Call Transcript</span><button className="btn small" disabled={!d.transcript} onClick={() => setTr(true)}>View Transcript</button></div>
        {tr && d.transcript && <Modal title="Call Transcript" icon="phone" wide onClose={() => setTr(false)} footer={<button className="btn" onClick={() => setTr(false)}>Close</button>}><div className="ecas-msgs" style={{ maxHeight: 420, overflow: "auto" }}>{d.transcript.map((m: any, i: number) => <div key={i} className={`msg ${m.who}`}><span>{m.text}</span></div>)}</div></Modal>}
      </Card>
    </div>
  );
}

// Countdown shown beside a crew that is working a stage with a known end: on scene, at hospital or in handover.
function timeLeft(r: any, inc: any, now: number) {
  if (!['AT SCENE', 'AT HOSPITAL', 'HANDOVER', 'AT CUSTODY', 'BOOKING IN'].includes(r.status)) return null;
  const txt = (t: string) => <span className="cdown"><Icon n="clock" size={12} /> {t}</span>;
  if (r.status === 'AT SCENE') {
    if (inc.custodyState === 'pending') return txt('Awaiting custody decision');
    if (inc.custodyState === 'custody' && !inc.conveyingBy && r.loadUntil) return <span className="cdown"><Icon n="clock" size={12} /> <b className="mono">{mmss(Math.max(0, (r.loadUntil - now) / 1000))}</b> until transporting</span>;
    if (inc.custodyState === 'custody' && !inc.conveyingBy) return txt(inc.vanRequested ? 'Awaiting a Police Van' : 'Preparing for transport');
    if (inc.custodyState === 'release') return <span className="cdown"><Icon n="clock" size={12} /> <b className="mono">{mmss(Math.max(0, (r.dwellUntil - now) / 1000))}</b> until clear</span>;
    if (inc.decision === 'pending') return txt('Awaiting transport decision');
    if (inc.decision === 'transport' && !inc.conveyingBy && r.type !== 'DCA') return txt('Awaiting transport vehicle');
    if (inc.decision === 'transport' && r.loadUntil) return <span className="cdown"><Icon n="clock" size={12} /> <b className="mono">{mmss(Math.max(0, (r.loadUntil - now) / 1000))}</b> until transporting</span>;
    if (inc.decision === 'discharge') return <span className="cdown"><Icon n="clock" size={12} /> <b className="mono">{mmss(Math.max(0, (r.dwellUntil - now) / 1000))}</b> until clear</span>;
    return <span className="cdown"><Icon n="clock" size={12} /> <b className="mono">{mmss(Math.max(0, (r.dwellUntil - now) / 1000))}</b> until assessment complete</span>;
  }
  if (r.status === 'AT CUSTODY') return txt(r.cellsNeeded ? 'Waiting for a cell' : 'Arriving');
  if (r.status === 'BOOKING IN') return <span className="cdown"><Icon n="clock" size={12} /> <b className="mono">{mmss(Math.max(0, (r.dwellUntil - now) / 1000))}</b> until booked in</span>;
  if (r.redirectTo) return txt('Being redirected to another hospital');
  return <span className="cdown"><Icon n="clock" size={12} /> <b className="mono">{mmss(Math.max(0, (r.dwellUntil - now) / 1000))}</b> {r.status === 'AT HOSPITAL' ? 'until handover' : 'until clear'}</span>;
}

function Dispatch({ g, inc, now }: any) {
  const [etas, setEtas] = useState<any[]>([]);
  const open = inc.status !== 'CLEARED';
  useEffect(() => {
    if (!open) { setEtas([]); return; }
    let live = true; const load = () => window.api.eta(inc.id).then((r: any[]) => { if (live) setEtas(r); });
    load(); const t = setInterval(load, 3000); return () => { live = false; clearInterval(t); };
  }, [inc.id, open]);
  const assigned = g.resources.filter((r: any) => r.incidentId === inc.id);
  const bestFree = etas.find((e) => !e.busy && !e.oos && (inc.service === 'ambulance' || e.fits));
  // Eligible = free. Busy on a lower-priority job = can be taken. Anything else needs a deliberate dispatcher override.
  const catOf = (id: string) => g.incidents.find((i: any) => i.id === id)?.category as number | undefined;
  const tierOf = (e: any): { id: string; reason?: string } => {
    if (!e.busy && !e.oos) return { id: 'free' };
    if (e.oos) return { id: 'override', reason: 'Out of service (available for emergencies only)' };
    const c = e.incidentId ? catOf(e.incidentId) : undefined;
    if (e.status === 'TRANSPORTING') return { id: 'override', reason: 'Carrying a patient to hospital' };
    if (c && c > inc.category) return { id: 'lower', reason: `On a lower priority call (${catName(c)})` };
    return { id: 'override', reason: c ? (c === inc.category ? `On a ${catName(c)} call, the same priority` : `On a higher priority call (${catName(c)})`) : 'Already committed' };
  };
  const TIERS = [
    { id: 'free', title: 'Eligible now', hint: 'Free to send' },
    { id: 'lower', title: 'Can be reallocated', hint: 'Busy on a lower priority call' },
    { id: 'override', title: 'Not eligible · dispatcher override only', hint: 'Committed to equal or higher priority work' },
  ];
  const tl = (inc.timeline && inc.timeline.length ? inc.timeline : [{ t: inc.createdAt, text: `Incident ${inc.id} created as ${catName(inc.category)}` }]).slice().reverse();
  const drag = (e: React.DragEvent, cs: string) => { e.dataTransfer.setData('text/plain', 'dispatchx-res:' + cs); e.dataTransfer.effectAllowed = 'move'; };
  return (
    <div className="iw-split">
      <div className="iw-col">
        {open && (
          <Card icon="truck" title="Eligible Resources" right={<span className="muted small">{etas.filter((e) => tierOf(e).id === 'free').length} eligible · {etas.length} vehicles</span>}>
            <div className="grp"><i className="sdot free" /> <b>{inc.service === 'fire' ? 'FIRE' : inc.service === 'police' ? 'POLICE' : 'AMBULANCE'}</b> <span className={`tag cat${inc.category}`}>{catName(inc.category)}</span></div>
            {etas.length === 0 && <p className="sub">No vehicles are available.</p>}
            {TIERS.map((t) => {
              const dd: any = { showReallocatable: true, showOverride: true, ...((getState() as any)?.settings?.dispatch || {}) };
              if ((t.id === 'lower' && !dd.showReallocatable) || (t.id === 'override' && !dd.showOverride)) return null;
              const list = etas.filter((e) => tierOf(e).id === t.id);
              if (!list.length) return null;
              return (<div key={t.id} className={`tier ${t.id}`}>
                <div className="tierhead"><span className={`tierdot ${t.id}`} /><b>{t.title}</b><span className="muted small">{t.hint}</span></div>
                <div className="reslist">
                  {list.map((e) => { const ti = tierOf(e); return (
                    <div key={e.callsign} className={`resrow ${e.busy ? 'busy' : ''} ${ti.id} ${bestFree && bestFree.callsign === e.callsign ? 'rec' : ''}`} draggable={canDrag(e.status)} onDragStart={(ev) => drag(ev, e.callsign)} onClick={() => requestAllocate(e.callsign, inc.id)}>
                      <span className="resico"><Icon n={ti.id === 'override' ? 'lock' : 'truck'} size={18} /></span>
                      <div className="resmain"><div><b className="mono">{e.callsign}</b>{bestFree && bestFree.callsign === e.callsign && <span className="recbadge">★ RECOMMENDED</span>}{inc.service !== 'ambulance' && e.fits && <span className="fitbadge">NEEDED</span>}</div>
                        <div className="muted small">{TYPE_NAME[e.type]}{e.busy && e.incidentId ? ` · on ${e.incidentId}` : ''}</div>
                        {ti.reason && <div className="whynot">{ti.reason}</div>}</div>
                      <div className="resright"><span className={`stag ${e.busy || e.oos ? 'busy' : 'free'}`}>{statusLabel(e.status)}</span><span className="mono small">{mmss(e.etaSec)} ~ {((e.roadM ?? e.distM) / 1609.34).toFixed(1)} mi</span></div>
                      <button className={`btn small allocbtn ${ti.id === 'override' ? 'warnbtn' : 'primary'}`} onClick={(ev) => { ev.stopPropagation(); requestAllocate(e.callsign, inc.id); }}>{ti.id === 'free' ? 'Allocate' : ti.id === 'lower' ? 'Reallocate' : 'Override'}</button>
                    </div>); })}
                </div>
              </div>);
            })}
          </Card>
        )}
        <Card icon="list" title="Allocated Resources" right={<span className="count-chip">{assigned.length}</span>}>
          {assigned.length === 0 && <p className="sub">No resources are allocated to this incident yet.</p>}
          {assigned.map((r: any) => (
            <div className="resrow alloc" key={r.callsign}>
              <span className="resico live"><Icon n="truck" size={18} /></span>
              <div className="resmain"><b className="mono">{r.callsign}</b><div className="muted small">{TYPE_NAME[r.type]}</div></div>
              <div className="resright"><span className="stag busy">{statusLabel(statusText(r, now))}</span>{r.status === 'ALLOCATED' && <span className="small muted">turning out…</span>}{timeLeft(r, inc, now)}{r.status === 'MOBILE' && r.etaAt > 0 && <span className="mono small">ETA {mmss((r.etaAt - now) / 1000)}</span>}</div>
              <button className="btn danger small" onClick={() => requestStandDown(r.callsign)}>Stand Down</button>
            </div>
          ))}
        </Card>
      </div>
      <Card icon="clock" title="Incident Timeline" className="tlcard">
        <ol className="tl">{tl.map((e: any, i: number) => <li key={i}><span className="mono">{fmtClock(e.t, true)}</span><span>{e.text}</span></li>)}</ol>
      </Card>
    </div>
  );
}

function Manage({ g, inc }: any) {
  const [reason, setReason] = useState(''); const [confirm, setConfirm] = useState(false);
  const open = inc.status !== 'CLEARED';
  const assigned = g.resources.filter((r: any) => r.incidentId === inc.id).length;
  const need = inc.required ?? REQUIRED[inc.category];
  const fire = inc.service !== 'ambulance', svcTop = inc.service === 'police' ? 21 : inc.service === 'fire' ? 11 : 1, svcLow = inc.service === 'police' ? 23 : inc.service === 'fire' ? 13 : 4, svcWord = inc.service === 'police' ? 'Police' : inc.service === 'fire' ? 'Fire' : 'Ambulance';
  const cat = async (delta: number) => { const r = await act({ type: 'INCIDENT_CATEGORY', incidentId: inc.id, delta }); toast(r.ok ? 'ok' : 'warn', r.ok ? `${fire ? 'Grade' : 'Category'} ${delta < 0 ? 'upgraded' : 'downgraded'} to ${r.category}.` : r.error || ''); };
  return (
    <div className="iw-grid3">
      <Card icon="up" title="Call Priority">
        <div className="kv"><span>{fire ? 'Current Grade' : 'Current Category'}</span><b>{svcWord} {catName(inc.category)}</b></div>
        <div className="btnpair"><button className="btn" disabled={!open || inc.category === svcTop} onClick={() => cat(-1)}><Icon n="up" size={14} /> UPGRADE</button><button className="btn" disabled={!open || inc.category >= svcLow} onClick={() => cat(1)}><Icon n="down" size={14} /> DOWNGRADE</button></div>
      </Card>
      <Card icon="lock" title="Close Call">
        <div className="kv"><span>Status</span><b>{inc.status}</b></div>
        <textarea className="reason" placeholder="Reason for closing…" value={reason} disabled={!open} onChange={(e) => setReason(e.target.value)} />
        <button className="btn danger wide" disabled={!open || !reason.trim()} onClick={() => setConfirm(true)}><Icon n="lock" size={14} /> CLOSE CALL</button>
      </Card>
      <Card icon="list" title={fire ? 'Full Attendance' : 'Required Resources'}>
        {fire ? <div className="attend">
          {(inc.attendNow || (inc.attend || []).map((a: any) => ({ ...a, sent: 0, here: 0 }))).map((a: any) => (
            <div key={a.key} className={'arow ' + (a.here >= a.n ? 'ok' : 'miss') + (a.essential ? ' ess' : '')}>
              <span><b>{a.n} × {a.label}</b>{a.essential && <> <span className="ess-tag">ESSENTIAL</span></>}</span>
              <span className="muted small">{a.here} on scene · {a.sent} sent</span>
            </div>))}
          {inc.attendFull && <div className="muted small">Full attendance is on scene.</div>}
          {!!(inc.missingEssential || []).length && inc.workDone >= inc.workMin && <div className="warnbox">The incident cannot close until it has: {inc.missingEssential.join(', ')}.</div>}
          <div className="muted small">{inc.slotStart ? 'This is a booked appointment: the target is the end of the slot. ' : ''}Any suitable vehicle can start the job. Work is slower until the full attendance arrives, and full attendance pays a credit bonus.</div>
        </div> : <div className="reqrow" style={{ borderLeftColor: CATC[inc.category] }}><div><b>AMBULANCE</b><div className="muted small">{catName(inc.category)}</div></div><div className="reqn"><b>{need}</b> <span className="muted small">REQ</span> · <b className={assigned >= need ? 'okc' : ''}>{assigned}</b> <span className="muted small">ALLOCATED</span></div></div>
      }
      </Card>
      {confirm && (
        <Modal title="Close this call?" icon="lock" tone="warn" onClose={() => setConfirm(false)} sub={`${inc.id} will be closed${assigned ? ` and ${assigned} allocated vehicle${assigned > 1 ? 's' : ''} released` : ''}.`}
          footer={<><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn danger" onClick={async () => { const r = await act({ type: 'INCIDENT_CLOSE', incidentId: inc.id, reason: reason.trim() }); setConfirm(false); toast(r.ok ? 'ok' : 'error', r.ok ? `Incident ${inc.id} closed.` : r.error || ''); }}>Close call</button></>}>
          <div className="incbox"><b>Reason:</b> {reason}</div>
        </Modal>
      )}
    </div>
  );
}

export default function IncidentWindow({ g, id }: { g: any; id: string }) {
  useTicker();
  const [tab, setTab] = useState<'details' | 'dispatch' | 'manage'>('dispatch');
  const inc = g.incidents.find((i: any) => i.id === id);
  useEffect(() => { document.title = `Incident ${id}`; }, [id]);
  if (!inc) return <div className="page"><button className="btn" onClick={() => window.close()}>Close window</button><h2>Incident {id}</h2><p className="sub">This incident has been removed from the call stacks.</p></div>;
  const now = simNow(g);
  const hAd = splitAddress(inc.location), hNeed = inc.required ?? REQUIRED[inc.category], hAssigned = g.resources.filter((r: any) => r.incidentId === inc.id).length;
  const waiting = !inc.firstArrivalAt && inc.status !== 'CLEARED';
  const label = inc.status === 'CLEARED' ? 'CLOSED' : waiting ? (inc.status === 'ALLOCATED' ? 'RESPONDING' : 'WAITING') : inc.status;
  const targetLeft = (inc.targetSec ?? g.rules.targets[inc.category]) - (now - inc.createdAt) / 1000;
  const viewOnMap = () => { act({ type: 'MAP_FOCUS', id: inc.id, lat: inc.lat, lng: inc.lng }); window.api.openWindow('/map', null); };
  return (
    <div className="iw">
      <div className="iw-top"><button className="btn" onClick={() => window.close()}>← Close window</button></div>
      <div className="iw-head" style={{ borderLeftColor: CATC[inc.category] }}>
        <div className="iw-fields">
          <div><small>INCIDENT NUMBER</small><b className="mono big">{inc.id}</b></div>
          <div><small>CALL TAKER NAME</small><b>{inc.callTaker || 'Automatic Call Generator'}</b></div>
          <div><small>CALL TYPE</small><b>{inc.complaint || '—'}</b></div>
          <div className="iw-addr"><small>INCIDENT ADDRESS</small><b>{[hAd.street, hAd.town, hAd.postcode].filter(Boolean).join(', ') || '—'}</b></div>
          <div><small>REQUIRED RESOURCES</small><b>{hNeed} {inc.service === 'fire' ? 'appliance' : inc.service === 'police' ? 'vehicle' : 'ambulance'}{hNeed === 1 ? '' : 's'} <span className={'iw-alloc' + (hAssigned >= hNeed ? ' ok' : '')}>· {hAssigned} allocated</span></b></div>
          <div className="chips"><span className="chip">STATUS <b>{inc.status}</b></span><span className="chip cat" style={{ background: CATC[inc.category] }}>{inc.service !== 'ambulance' ? 'GRADE' : 'CATEGORY'} <b>{catShort(inc.category).replace('CAT ', '')}</b></span>{(inc.linkedIds && inc.linkedIds.length ? inc.linkedIds : inc.linkedId ? [inc.linkedId] : []).map((lid: string) => { const o = g.incidents.find((x: any) => x.id === lid); const sv = o ? (o.service === 'fire' ? 'FIRE' : o.service === 'police' ? 'POLICE' : 'AMBULANCE') : ''; return <button key={lid} className="chip linkchip" title={`Open the linked incident ${lid}`} onClick={() => openIncident(lid)}>LINKED{sv ? ` · ${sv}` : ''} <b>{lid}</b></button>; })}<span className="chip">SERVICE <b>{inc.service === 'fire' ? 'FIRE' : inc.service === 'police' ? 'POLICE' : 'AMBULANCE'}</b></span></div>
        </div>
        <div className="iw-actions">
          <button className="mapbtn" onClick={viewOnMap}><Icon n="pin" size={18} />VIEW ON MAP</button>
          <div className="timer"><b className="mono">{hhmmss((inc.closedAt || now) - inc.createdAt)}</b><small><Icon n="clock" size={11} /> {label}{!inc.firstArrivalAt && inc.status !== 'CLEARED' ? ` · target ${targetLeft < 0 ? 'missed' : (targetLeft >= 7200 ? `${Math.floor(targetLeft / 3600)}h ${String(Math.floor((targetLeft % 3600) / 60)).padStart(2, '0')}m` : mmss(targetLeft))}` : ''}</small></div>
        </div>
      </div>
      <Flags list={inc.details?.flags} />
      <TransportPanel g={g} inc={inc} />
      <CustodyPanel g={g} inc={inc} />
      <div className="iw-tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} style={tab === k ? { background: CATC[inc.category] } : undefined} onClick={() => setTab(k)}>{l.toUpperCase()}</button>)}</div>
      {tab === 'details' && <Details inc={inc} />}
      {tab === 'dispatch' && <Dispatch g={g} inc={inc} now={now} />}
      {tab === 'manage' && <Manage g={g} inc={inc} />}
    </div>
  );
}
