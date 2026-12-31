import { catName } from '../themes';
import { useEffect, useRef, useState } from 'react';
import { act, mmss, useTicker } from '../store';
import { Icon, toast, ask } from '../ui';
import BANK from '../shared/triage-bank.json';
import { findGroup } from '../catalogue';
import { ServiceChoice, FireWizard, FireSummary } from './EcasFire';
import { hasFire } from '../serviceView';

const B: any = BANK;
const CAT_TEXT = ['', 'Life-threatening', 'Emergency', 'Urgent', 'Less urgent', 'Healthcare professional admission, patient needs hospital transport', 'Alternative community pathway, no ambulance response'];
const WHAT = ['happened', 'name', 'dob'];
const yn = (v: string) => (v === 'yes' ? 'Yes' : v === 'no' ? 'No' : '');

function Transcript({ c }: { c: any }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [c.transcript?.length]);
  return (
    <div className="card ecas-tr">
      <div className="ecas-h"><Icon n="phone" size={14} /> CALLER TRANSCRIPT</div>
      <div className="ecas-msgs">
        {(c.transcript || []).map((m: any, i: number) => <div key={i} className={`msg ${m.who}`}><span>{m.text}</span></div>)}
        <div ref={end} />
      </div>
      <div className="ecas-foot">Pathways triage in progress. Ask the questions in the panel.</div>
    </div>
  );
}

export function AskRow({ c, k, text, locked }: { c: any; k: string; text: string; locked?: boolean }) {
  const asked = c.t.asked[k];
  return (
    <button className={'qrow' + (asked ? ' done' : '') + (locked ? ' locked' : '')} disabled={locked || asked} onClick={() => act({ type: 'CALL_ASK', id: c.id, qid: k })}>
      <Icon n={asked ? 'ok' : locked ? 'lock' : 'phone'} size={13} /><span>{text}</span>
    </button>
  );
}

function Wizard({ c, onEnd }: { c: any; onEnd: () => void }) {
  const rec = c.t.rec, asked = c.t.asked;
  const primaryDone = 'breathing' in rec && 'conscious' in rec;
  const arrest = rec.breathing === 'no' && rec.conscious === 'no';
  const infoDone = ['happened', 'name', 'dob', 'address'].every((k) => asked[k]);
  const gid = c.truth.group;
  const grp = findGroup(gid);
  const condUnlocked = primaryDone && infoDone;
  const remaining = arrest ? 0 : [...['when', 'people'], ...grp.questions.map((q: any) => gid + '.' + q.id)].filter((k) => !asked[k]).length;
  const rec1 = (qid: string, v: string) => act({ type: 'CALL_RECORD', id: c.id, qid, value: v });
  const d = c.disposition;

  const Done = ({ label }: { label: string }) => <div className="sdone"><Icon n="ok" size={12} /> {label} — COMPLETE</div>;
  const Head = ({ icon, label }: { icon: string; label: string }) => <div className="shead"><Icon n={icon} size={12} /> {label}</div>;

  return (
    <div className="ecas-side">
      {d && (
        <div className="card tri-done">
          <div className="ecas-h tick"><Icon n="ok" size={15} /> TRIAGE COMPLETE</div>
          <Disposition c={c} onEnd={onEnd} />
        </div>
      )}

      {!primaryDone && (
        <div className="card tri-card">
          <div className="between"><div className="ecas-h tick"><Icon n="shield" size={15} /> PRIMARY TRIAGE</div><span className="muted small">Question {'breathing' in rec ? 2 : 1} of 2</span></div>
          <div className="qtext">{B.core[('breathing' in rec ? 'conscious' : 'breathing')].ask}</div>
          <div className="ynrow">
            <button className="yn yes" onClick={() => rec1('breathing' in rec ? 'conscious' : 'breathing', 'yes')}><Icon n="ok" size={16} /> Yes</button>
            <button className="yn no" onClick={() => rec1('breathing' in rec ? 'conscious' : 'breathing', 'no')}><Icon n="x" size={16} /> No</button>
          </div>
          {'breathing' in rec && <div className="small muted" style={{ marginTop: 10 }}>Breathing: <b>{yn(rec.breathing)}</b></div>}
        </div>
      )}

      <div className="card tri-card">
        <div className="ecas-h tick"><Icon n="list" size={15} /> PATHWAYS TRIAGE</div>
        {arrest && <div className="alertbox"><Icon n="warn" size={15} /> Cardiac arrest recognised. Category 1. Collect the details, then determine the category and give CPR advice.</div>}
        {primaryDone ? <Done label="CRITICAL CHECKS" /> : <div className="slocked"><Icon n="lock" size={12} /> Critical checks — answer the primary triage first</div>}

        <Head icon="warn" label="WHAT HAPPENED" />
        {infoDone ? <Done label="WHAT HAPPENED" /> : WHAT.map((k) => <AskRow key={k} c={c} k={k} locked={!primaryDone} text={B.core[k].ask} />)}
        <Head icon="pin" label="INCIDENT LOCATION" />
        {asked.address ? <Done label="INCIDENT LOCATION" /> : <AskRow c={c} k="address" locked={!primaryDone} text={B.core.address.ask} />}
        {infoDone && !asked.address && null}

        <Head icon="info" label="CONDITION QUESTIONS" />
        {!condUnlocked ? <div className="slocked"><Icon n="lock" size={12} /> Locked until primary triage and information triage are complete</div> : arrest ? (
          <div className="slocked">No condition questions are needed for a cardiac arrest.</div>
        ) : (<>
          <div className={'script' + (c.t.bridged ? ' read' : '')}>
            <div><Icon n="info" size={13} /> <i>{B.core.bridge}</i></div>
            <button className="btn small" disabled={c.t.bridged} onClick={() => act({ type: 'CALL_BRIDGE', id: c.id })}>{c.t.bridged ? '✓ Read to Caller' : 'Read to Caller'}</button>
          </div>
          <AskRow c={c} k="when" locked={!c.t.bridged} text={B.core.when.ask} />
          <AskRow c={c} k="people" locked={!c.t.bridged} text={B.core.people.ask} />
          <div className="small muted" style={{ margin: '8px 0 4px' }}>Condition-specific questions:</div>
          {grp.questions.map((q: any) => <AskRow key={q.id} c={c} k={gid + '.' + q.id} locked={!c.t.bridged} text={q.ask} />)}
        </>)}

        {condUnlocked && (arrest || c.t.bridged) && (
          <button className="btn primary wide big" style={{ marginTop: 12 }} onClick={() => act({ type: 'CALL_DISPOSE', id: c.id })}>
            <Icon n="ok" size={14} /> {d ? 'Recalculate Category' : remaining > 0 ? `Determine Category (${remaining} not asked)` : 'Determine Category'}
          </button>
        )}
      </div>

      <div className="card dcard">
        <div className="between"><div className="ecas-h tick"><Icon n="up" size={14} /> DISPOSITION</div><span className="muted small">{d ? 'Predicted' : 'Pending'}</span></div>
        <div className="srow"><span>Ambulance</span>{d ? <b className="catpill" style={{ borderColor: `var(--c${d.category})`, color: `var(--c${d.category})` }}><i style={{ background: `var(--c${d.category})` }} />{catName(d.category)} <small>· {CAT_TEXT[d.category]}</small></b> : <b className="muted small">Not required</b>}</div>
      </div>
    </div>
  );
}

function Disposition({ c, onEnd }: { c: any; onEnd: () => void }) {
  const d = c.disposition;
  return (
    <div className="dispo">
      <div className="dcat" style={{ borderColor: `var(--c${d.category})` }}>
        <div><span className="muted small">AMBULANCE CATEGORY</span><b>{catName(d.category)}</b></div>
        <i style={{ background: `var(--c${d.category})` }} />
      </div>
      <div className="small muted">{CAT_TEXT[d.category]} · <span className="mono">{d.code}</span> · {d.label}</div>
      <p className="rationale">Rationale: {d.rationale}</p>
      <div className="advice">
        <b>ADVISE THE CALLER</b>
        <p>{d.advice}</p>
        <button className="btn small" disabled={c.t.advised} onClick={() => act({ type: 'CALL_ADVISED', id: c.id })}>{c.t.advised ? '✓ Advice read to caller' : 'Read Advice to Caller'}</button>
      </div>
      <button className="btn primary wide big" disabled={!c.t.advised} onClick={onEnd}><Icon n="phone" size={14} /> End Call &amp; Complete</button>
    </div>
  );
}

function Summary({ c, f }: { c: any; f: any }) {
  const t = c.truth, d = c.disposition;
  const Row = ({ k, v }: any) => <div className="srow"><span>{k}</span><b>{v || '—'}</b></div>;
  return (<>
    <div className="card sum"><h3>CALLER</h3><Row k="Name" v={c.t.said.happened ? t.callerName : ''} /><Row k="Telephone" v={c.number} /><Row k="Caller type" v="Member of Public" /></div>
    <div className="card sum"><h3>LOCATION</h3><Row k="Address" v={f.address} /></div>
    <div className="card sum"><h3>PATIENT</h3><Row k="Name" v={f.name} /><Row k="Date of birth" v={f.dob} /><Row k="Breathing" v={yn(c.t.rec.breathing)} /><Row k="Conscious and awake" v={yn(c.t.rec.conscious)} /></div>
    <div className="card sum"><h3>INCIDENT</h3><Row k="Description" v={f.happened} /><Row k="Complaint" v={c.disposition ? (c.disposition.arrest ? 'Cardiac arrest' : findGroup(c.truth.group)?.label) : ''} /><Row k="When" v={c.t.said.when} /></div>
    <div className="card sum"><h3>SERVICES &amp; CLASSIFICATION</h3>
      <div className="srow"><span>Ambulance</span>{d ? <b className="catpill" style={{ borderColor: `var(--c${d.category})`, color: `var(--c${d.category})` }}><i style={{ background: `var(--c${d.category})` }} />{catName(d.category)} <small>· {CAT_TEXT[d.category]}</small></b> : <b className="muted">Not yet determined</b>}</div>
    </div>
  </>);
}

export default function Ecas({ g, id, onClose }: { g: any; id: string; onClose: () => void }) {
  useTicker();
  const c = g.calls.queue.find((x: any) => x.id === id);
  const [tab, setTab] = useState<'details' | 'triage' | 'complete'>('triage');
  const [busy, setBusy] = useState(false);
  if (!c || !c.t) return (<div className="page"><p className="empty">This call has ended.</p><button className="btn" onClick={onClose}>Back to the queue</button></div>);
  const fireCall = c.t.service === 'fire', pickSvc = c.t.service === null;
  const f = { name: c.t.said.name || (c.t.asked.name ? 'Unknown' : ''), dob: c.t.said.dob || '', address: c.t.said.address || '', happened: c.t.said.happened || '' };
  const secs = (Date.now() - (c.answeredAt || Date.now())) / 1000;
  const create = async () => {
    setBusy(true);
    const r = await act({ type: 'CALL_COMPLETE', id: c.id, fields: f }); setBusy(false);
    if (r?.ok) { toast('ok', `Incident ${r.incidentId} created as ${catName(c.disposition.category)}.`); onClose(); } else toast('error', r?.error || 'Could not create the incident.');
  };
  const Chip = ({ icon, k, v }: any) => <span className="echip"><Icon n={icon} size={12} /> <span className="muted">{k}</span> <b className="mono">{v}</b></span>;
  return (
    <div className={'page ecas' + (fireCall ? ' svc-fire' : '')}>
      <div className="row between">
        <div><a className="back" href="#/calls" onClick={(e) => { e.preventDefault(); onClose(); }}>← Call queue</a>
          <h1 style={{ margin: '4px 0 0' }}>Emergency Call Assessment System: 999 <span className="mode">{g.calls.mode === 'manual' ? 'MANUAL MODE' : 'AUTO MODE'}</span></h1>
          <p className="sub" style={{ margin: 0 }}>Eligible services: Ambulance{hasFire(g) ? ', Fire' : ''}</p></div>
        <div className="row" style={{ gap: 8 }}>
          <div className="seg">{['manual', 'auto'].map((m) => <button key={m} className={g.calls.mode === m ? 'on' : ''} onClick={() => act({ type: 'CALL_MODE_SET', mode: m })}>{m === 'manual' ? 'Manual' : 'Auto'}</button>)}</div>
          <button className={'btn' + (c.hold ? ' primary' : '')} onClick={() => act({ type: 'CALL_HOLD', id: c.id, hold: !c.hold })}>{c.hold ? 'Resume call' : 'Hold'}</button>
          <button className="btn danger" onClick={() => { if (ask('Abandon this call? The caller will be disconnected.')) { act({ type: 'CALL_DROP', id: c.id }); onClose(); } }}>Abandon</button>
        </div>
      </div>
      <div className="row wrap echips">
        <span className={'echip live' + (c.hold ? ' hold' : '')}>{c.hold ? 'On hold' : 'Active'}</span>
        <Chip icon="doc" k="INCIDENT" v={c.id} /><Chip icon="clock" k="TIMER" v={mmss(secs)} /><Chip icon="phone" k="CALLER NO." v={c.number} />
        <Chip icon="info" k="CALLER" v={c.t.asked.happened ? c.truth.callerName : '—'} />
      </div>
      <div className="etabs">
        {([['details', 'Incident Details'], ['triage', 'Pathway Triage'], ['complete', 'Complete Call']] as const).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>))}
      </div>
      {tab === 'triage' && <div className="ecas-grid"><Transcript c={c} />{pickSvc ? <ServiceChoice c={c} /> : fireCall ? <FireWizard g={g} c={c} onEnd={() => setTab('complete')} /> : <Wizard c={c} onEnd={() => setTab('complete')} />}</div>}
      {tab === 'details' && <div className="ecas-grid one"><div>{fireCall ? <FireSummary g={g} c={c} /> : pickSvc ? <p className="empty">Choose the service first.</p> : <Summary c={c} f={f} />}</div></div>}
      {tab === 'complete' && fireCall && (
        <div className="ecas-grid">
          <div><FireSummary g={g} c={c} /></div>
          <div className="card">
            <div className="ecas-h">CALL ACTIONS</div>
            <p className="sub">The fire incident already exists, so crews can be sent. End the call when you have everything you need.</p>
            {!c.incidentId && <div className="alertbox"><Icon n="warn" size={15} /> Ask for the address and what has happened first.</div>}
            <button className="btn primary wide big" disabled={!c.incidentId || busy} onClick={async () => { setBusy(true); const r = await act({ type: 'CALL_COMPLETE', id: c.id }); setBusy(false); if (r?.ok) { toast('ok', `Fire incident ${r.incidentId} is on the stack.`); onClose(); } else toast('error', r?.error || 'Could not end the call.'); }}>{busy ? 'Ending…' : 'End Call'}</button>
            <button className="btn wide" style={{ marginTop: 8 }} onClick={() => setTab('triage')}>← Back to triage</button>
          </div>
        </div>
      )}
      {tab === 'complete' && !fireCall && (
        <div className="ecas-grid">
          <div><Summary c={c} f={f} /></div>
          <div className="card">
            <div className="ecas-h">CALL ACTIONS</div>
            <p className="sub">Review the incident summary, then create the incident to complete the call.</p>
            {!c.disposition && <div className="alertbox"><Icon n="warn" size={15} /> Triage is not finished. Work out the Category first.</div>}
            <button className="btn primary wide big" disabled={!c.disposition || busy || !f.address} onClick={create}>{busy ? 'Creating…' : c.disposition?.category === 6 ? 'Record & Close (No Ambulance)' : 'Create Incident'}</button>
            {!f.address && <p className="sub" style={{ marginTop: 6 }}>The address has not been recorded yet.</p>}
            <button className="btn wide" style={{ marginTop: 8 }} onClick={() => setTab('triage')}>← Back to triage</button>
          </div>
        </div>
      )}
    </div>
  );
}
