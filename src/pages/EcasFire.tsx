import { act, useTicker } from '../store';
import { Icon, toast, openIncident } from '../ui';
import { catName } from '../themes';
import FC from '../shared/fire-calls.json';
import { AskRow } from './Ecas';

const F: any = FC;
const yn = (v: any) => (v === true ? 'Yes' : v === false ? 'No' : '');

/** "Which service do you need?" The first step of every call once a fire station is built. */
export function ServiceChoice({ c }: { c: any }) {
  const pick = async (service: string) => { const r = await act({ type: 'CALL_SERVICE', id: c.id, service }); if (r && r.ok === false && r.error) toast('warn', r.error); };
  return (
    <div className="ecas-side">
      <div className="card tri-card">
        <div className="ecas-h tick"><Icon n="shield" size={15} /> WHICH SERVICE DO YOU NEED?</div>
        <div className="qtext">{F.service.ask}</div>
        <p className="sub">Listen to what the caller asks for, then put them through to that service.</p>
        <div className="ynrow">
          <button className="yn yes" onClick={() => pick('ambulance')}><Icon n="truck" size={16} /> Ambulance</button>
          <button className="yn no" onClick={() => pick('fire')}><Icon n="flame" size={16} /> Fire</button>
        </div>
      </div>
    </div>
  );
}

export function FireWizard({ g, c, onEnd }: { g: any; c: any; onEnd: () => void }) {
  useTicker();
  const asked = c.t.asked, d = c.disposition, gid = c.truth.group;
  const follow: any[] = (F.types[gid] || { follow: [] }).follow;
  const coreDone = F.coreOrder.every((k: string) => asked[k]);
  const left = follow.filter((q) => !asked['f.' + q.id]).length;
  const inc = c.incidentId ? g.incidents.find((i: any) => i.id === c.incidentId) : null;
  const amb = inc && inc.linkedId ? g.incidents.find((i: any) => i.id === inc.linkedId) : null;
  const Head = ({ icon, label }: { icon: string; label: string }) => <div className="shead"><Icon n={icon} size={12} /> {label}</div>;
  return (
    <div className="ecas-side">
      {c.t.determined && d && (
        <div className="card tri-done">
          <div className="ecas-h tick"><Icon n="ok" size={15} /> TRIAGE COMPLETE</div>
          <div className="dispo">
            <div className="dcat" style={{ borderColor: `var(--c${d.category})` }}><div><span className="muted small">FIRE GRADE</span><b>{catName(d.category)}</b></div><i style={{ background: `var(--c${d.category})` }} /></div>
            <div className="small muted">{d.label}{d.personsReported ? ' · Persons Reported' : ''}</div>
            <p className="rationale">Rationale: {d.rationale}</p>
            {!!d.missed.length && <div className="alertbox"><Icon n="warn" size={15} /> Not asked: {d.missed.join(', ')}. The grade may be too low.</div>}
            <div className="advice"><b>ADVISE THE CALLER</b><p>{d.advice}</p>
              <button className="btn small" disabled={c.t.advised} onClick={() => act({ type: 'CALL_ADVISED', id: c.id })}>{c.t.advised ? '✓ Advice read to caller' : 'Read Advice to Caller'}</button></div>
            <button className="btn primary wide big" disabled={!c.t.advised} onClick={onEnd}><Icon n="phone" size={14} /> End Call &amp; Complete</button>
          </div>
        </div>
      )}

      {inc && (
        <div className="card tri-card">
          <div className="between"><div className="ecas-h tick"><Icon n="truck" size={15} /> INCIDENT CREATED</div><span className="mono small">{inc.id}</span></div>
          <p className="sub" style={{ margin: '4px 0 8px' }}>Crews can be sent now while the call carries on. New answers update the incident.</p>
          <button className="btn wide" onClick={() => openIncident(inc.id)}><Icon n="list" size={14} /> Open the incident to send crews</button>
          {amb && <button className="btn wide" style={{ marginTop: 6 }} onClick={() => openIncident(amb.id)}><span className="tag linked" style={{ marginLeft: 0 }}>Linked</span> &nbsp;Ambulance incident {amb.id}</button>}
        </div>
      )}

      <div className="card tri-card">
        <div className="ecas-h tick"><Icon n="list" size={15} /> FIRE CALL QUESTIONS</div>
        <div className="sdone"><Icon n="ok" size={12} /> SERVICE — FIRE</div>
        <Head icon="warn" label="FIRE CALL" />
        {F.coreOrder.map((k: string) => <AskRow key={k} c={c} k={k} text={F.core[k].ask} />)}
        <Head icon="info" label="INCIDENT QUESTIONS" />
        {!coreDone ? <div className="slocked"><Icon n="lock" size={12} /> Locked until the six fire call questions have been asked</div>
          : follow.map((q) => <AskRow key={q.id} c={c} k={'f.' + q.id} text={q.ask} />)}
        {coreDone && (
          <button className="btn primary wide big" style={{ marginTop: 12 }} disabled={!inc} onClick={() => act({ type: 'CALL_DISPOSE', id: c.id })}>
            <Icon n="ok" size={14} /> {c.t.determined ? 'Recalculate Grade' : left > 0 ? `Determine Grade (${left} not asked)` : 'Determine Grade'}
          </button>
        )}
      </div>

      <div className="card dcard">
        <div className="between"><div className="ecas-h tick"><Icon n="up" size={14} /> CLASSIFICATION</div><span className="muted small">{d ? 'So far' : 'Pending'}</span></div>
        <div className="srow"><span>Fire</span>{d ? <b className="catpill" style={{ borderColor: `var(--c${d.category})`, color: `var(--c${d.category})` }}><i style={{ background: `var(--c${d.category})` }} />{catName(d.category)} <small>· {d.label}</small></b> : <b className="muted small">Not yet known</b>}</div>
        <div className="srow"><span>Ambulance</span>{amb ? <b>Linked incident {amb.id}</b> : <b className="muted small">Not required</b>}</div>
      </div>
    </div>
  );
}

export function FireSummary({ g, c }: { g: any; c: any }) {
  const t = c.truth, d = c.disposition, s = c.t.said;
  const inc = c.incidentId ? g.incidents.find((i: any) => i.id === c.incidentId) : null;
  const Row = ({ k, v }: any) => <div className="srow"><span>{k}</span><b>{v || '—'}</b></div>;
  return (<>
    <div className="card sum"><h3>CALLER</h3><Row k="Name" v={c.t.asked.name ? t.callerName : ''} /><Row k="Telephone" v={c.number} /><Row k="Caller type" v="Member of Public" /><Row k="Somewhere safe" v={c.t.asked.name ? 'Asked' : ''} /></div>
    <div className="card sum"><h3>LOCATION</h3><Row k="Address" v={s.address} /></div>
    <div className="card sum"><h3>INCIDENT</h3><Row k="Description" v={s.happened} /><Row k="Type" v={d ? d.label : ''} /><Row k="Anyone trapped or inside" v={s.trapped} /><Row k="Anyone hurt" v={s.hurt} /><Row k="Spreading or dangerous" v={s.spread} />
      {Object.keys(s).filter((k) => k.startsWith('f.')).map((k) => <Row key={k} k={(F.types[t.group].follow.find((q: any) => 'f.' + q.id === k) || {}).ask} v={s[k]} />)}</div>
    <div className="card sum"><h3>SERVICES &amp; CLASSIFICATION</h3>
      <div className="srow"><span>Fire</span>{d ? <b className="catpill" style={{ borderColor: `var(--c${d.category})`, color: `var(--c${d.category})` }}><i style={{ background: `var(--c${d.category})` }} />{catName(d.category)}</b> : <b className="muted">Not yet known</b>}</div>
      <div className="srow"><span>Flags</span><b>{inc && inc.details && (inc.details.flags || []).length ? inc.details.flags.join(', ') : '—'}</b></div>
      <div className="srow"><span>Linked ambulance</span><b>{inc && inc.linkedId ? inc.linkedId : 'Not required'}</b></div></div>
  </>);
}
