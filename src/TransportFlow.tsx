import { useState } from 'react';
import { act, simNow } from './store';
import { Icon, Modal, toast } from './ui';

export const CAP_LABEL: Record<string, string> = { ed: 'A&E', paeds: 'Children', maternity: 'Maternity', stroke: 'Stroke', mtc: 'Major trauma', tu: 'Trauma unit', ppci: 'Heart attack', miu: 'Minor injuries' };
export const LEVEL_TONE: Record<string, string> = { Normal: 'good', Busy: 'warn', 'Under pressure': 'hot', Critical: 'bad' };
const LEVEL_WAIT: Record<string, string> = { Normal: 'about 2 min', Busy: 'about 6 min', 'Under pressure': 'about 15 min', Critical: '30 min or more' };
const miles = (a: number, b: number, c: number, d: number) => { const R = 6371000, r = Math.PI / 180, dl = (c - a) * r, dg = (d - b) * r; const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dg / 2) ** 2; return (2 * R * Math.asin(Math.sqrt(x))) / 1609.34; };
const SUIT_ORDER: Record<string, number> = { best: 0, ok: 1, bad: 2 };

/** Shows where an incident is in the transport process, and offers the decision when the crew have finished. */
export function TransportPanel({ g, inc }: { g: any; inc: any }) {
  const [flow, setFlow] = useState<'' | 'choose' | 'confirm'>('');
  const [pick, setPick] = useState('');
  const [alert, setAlert] = useState(false);
  const [dis, setDis] = useState(false);
  if (inc.status === 'CLEARED' || inc.category === 6 || inc.service !== 'ambulance') return null;
  const onScene = g.resources.filter((r: any) => r.incidentId === inc.id && r.status === 'AT SCENE');
  const hospitals: any[] = g.hospitals || [];
  const hosp = hospitals.find((h) => h.id === inc.hospitalId);
  const need = inc.need;
  const open = (h?: string) => { setPick(h || ''); setAlert(!!(need && need.serious)); setFlow('choose'); };

  const list = hospitals.map((h) => {
    const km = miles(inc.lat, inc.lng, h.lat, h.lng) * 1.35;
    return { ...h, mi: km, eta: Math.max(2, Math.round((km * 1.609) / 55 * 60 + 2)), suit: inc.suit?.[h.id] || 'best' };
  }).sort((a, b) => (a.diverted ? 1 : 0) - (b.diverted ? 1 : 0) || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.mi - b.mi);
  const chosen = list.find((h) => h.id === pick);

  const confirm = async () => {
    const r = await act({ type: 'TRANSPORT_CONFIRM', incidentId: inc.id, hospitalId: pick, prealert: alert });
    if (r?.ok) { toast('ok', `Transport to ${r.hospital} confirmed.`); setFlow(''); } else toast('error', r?.error || 'Could not confirm the destination.');
  };
  const discharge = async () => {
    const r = await act({ type: 'TRANSPORT_DISCHARGE', incidentId: inc.id });
    if (r?.ok) { toast('ok', 'Discharge on scene authorised. The crew will clear shortly.'); setDis(false); } else toast('error', r?.error || 'Could not discharge.');
  };

  let body: any = null;
  if (inc.decision === 'pending') {
    body = (<div className="tp pending">
      <div className="tp-main">
        <div className="tp-title"><Icon n="warn" size={16} /> Transport decision required</div>
        <p>{onScene.length ? onScene.map((r: any) => r.callsign).join(', ') : 'The crew'} {onScene.length > 1 ? 'have' : 'has'} finished assessment and treatment. Choose what happens to the patient.</p>
        <div className="tp-facts">
          <span><b>Crew assessment</b> {inc.crewAdvice === 'hospital' ? 'The patient needs hospital' : 'The patient could be discharged on scene'}</span>
          {need && <span><b>Patient need</b> {need.label}{need.serious ? ' · serious' : ''}</span>}
        </div>
      </div>
      <div className="tp-btns">
        <button className="btn primary big" onClick={() => open()}><Icon n="truck" size={15} /> Transport to Hospital</button>
        <button className="btn big" onClick={() => setDis(true)}>Discharge on Scene</button>
      </div>
    </div>);
  } else if (inc.decision === 'transport') {
    body = (<div className="tp info">
      <div className="tp-main">
        <div className="tp-title"><Icon n="truck" size={16} /> Transport to {inc.hospital}</div>
        <p>{inc.conveyingBy ? `${inc.conveyingBy} is conveying the patient. The destination is locked and cannot be changed during transport.` : inc.dcaRequested ? 'Waiting for a double crewed ambulance to reach the scene. Allocate one from the Dispatch tab.' : 'The crew are preparing the patient for transport.'}
          {inc.prealert ? ' Pre-alert sent.' : ''}</p>
      </div>
      {!inc.conveyingBy && <div className="tp-btns"><button className="btn" onClick={() => open(inc.hospitalId)}>Change destination</button></div>}
    </div>);
  } else if (inc.decision === 'discharge') {
    body = (<div className="tp info"><div className="tp-main"><div className="tp-title"><Icon n="ok" size={16} /> Discharged on scene</div><p>The crew will clear from the incident in about a minute.</p></div></div>);
  }

  return (<>
    {body}
    {flow === 'choose' && <Modal wide title="Transport to Hospital" sub="Step 1 of 2 · Choose the destination hospital" icon="truck" onClose={() => setFlow('')}
      footer={<><button className="btn" onClick={() => setFlow('')}>Cancel</button><button className="btn primary" disabled={!pick} onClick={() => setFlow('confirm')}>Next: Confirm destination</button></>}>
      {need && <div className="hp-need"><b>{need.label}</b> · {need.hint}</div>}
      <div className="hp-list" role="radiogroup" aria-label="Hospitals">
        {list.map((h) => (
          <button key={h.id} role="radio" aria-checked={pick === h.id} disabled={h.diverted} className={`hp-row ${pick === h.id ? 'on' : ''} ${h.diverted ? 'div' : ''}`} onClick={() => setPick(h.id)}>
            <div className="hp-main">
              <div className="hp-name"><b>{h.name}</b>
                {h.diverted ? <span className="hp-badge bad">On divert</span> : h.suit === 'best' ? <span className="hp-badge good">Recommended</span> : h.suit === 'ok' ? <span className="hp-badge warn">Can treat</span> : <span className="hp-badge bad">Cannot treat this patient</span>}</div>
              <div className="hp-caps">{h.caps.map((c: string) => <span key={c} className={`hp-cap ${need && (c === need.best) ? 'hit' : ''}`}>{CAP_LABEL[c] || c}</span>)}</div>
            </div>
            <div className="hp-side">
              <b>{h.mi.toFixed(1)} mi · ~{h.eta} min</b>
              <span className={`hp-load ${LEVEL_TONE[h.level] || 'good'}`}>{h.level || 'Normal'}</span>
              <span className="muted small">{h.queue?.length ? `${h.queue.length} vehicle${h.queue.length > 1 ? 's' : ''} at hospital` : 'No vehicles waiting'}</span>
            </div>
          </button>))}
      </div>
    </Modal>}
    {flow === 'confirm' && chosen && <Modal wide title="Confirm destination" sub="Step 2 of 2 · Check the details and confirm" icon="truck" onClose={() => setFlow('')}
      footer={<><button className="btn" onClick={() => setFlow('choose')}>Back</button><button className={'btn ' + (chosen.suit === 'bad' ? 'danger' : 'primary')} onClick={confirm}>{chosen.suit === 'bad' ? 'Confirm anyway' : 'Confirm destination'}</button></>}>
      <div className="hp-confirm">
        <div className="hp-big"><Icon n="pin" size={18} /> <b>{chosen.name}</b></div>
        <div className="kv"><span>Journey</span><b>{chosen.mi.toFixed(1)} mi · about {chosen.eta} min</b></div>
        <div className="kv"><span>Patient need</span><b>{need ? need.label : 'General emergency'}</b></div>
        <div className="kv"><span>Hospital pressure</span><b><span className={`hp-load ${LEVEL_TONE[chosen.level] || 'good'}`}>{chosen.level || 'Normal'}</span> expect a wait of {LEVEL_WAIT[chosen.level] || 'about 2 min'}</b></div>
        {chosen.suit === 'bad' && <div className="warnbox danger"><Icon n="warn" size={16} /><div><b>This hospital cannot treat this patient.</b> If you send them here the patient will stay there, handover will be delayed by about 4 minutes, and you will lose 40 credits.</div></div>}
        {chosen.suit === 'ok' && <div className="warnbox"><Icon n="warn" size={16} /><div>This hospital can treat the patient, but it is not the ideal destination. Expect a small delay.</div></div>}
        {chosen.suit === 'best' && <div className="hp-ok"><Icon n="ok" size={15} /> A suitable destination for this patient.</div>}
        <label className="check hp-pre"><input type="checkbox" checked={alert} onChange={(e) => setAlert(e.target.checked)} /> <span><b>Send a pre-alert to the hospital</b><span className="sub" style={{ display: 'block', margin: 0 }}>{need && need.serious ? 'Recommended for a serious patient. The team is ready on arrival, handover is faster, and you earn 25 bonus credits. Without one, handover is delayed.' : 'Not usually needed for this patient. It makes handover a little quicker.'}</span></span></label>
      </div>
    </Modal>}
    {dis && <Modal title="Discharge on scene?" icon="ok" tone="warn" sub="The patient will not be taken to hospital." onClose={() => setDis(false)}
      footer={<><button className="btn" onClick={() => setDis(false)}>Cancel</button><button className="btn primary" onClick={discharge}>Discharge on Scene</button></>}>
      <p className="sub" style={{ margin: 0 }}>{inc.crewAdvice === 'hospital' ? 'The crew advised that this patient needs hospital. ' : ''}The crew will clear from the incident in about a minute and be available again.</p>
    </Modal>}
  </>);
}
