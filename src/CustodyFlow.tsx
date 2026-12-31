import { useState } from 'react';
import { act } from './store';
import { Icon, Modal, toast } from './ui';

const miles = (a: number, b: number, c: number, d: number) => { const R = 6371000, r = Math.PI / 180, dl = (c - a) * r, dg = (d - b) * r; const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dg / 2) ** 2; return (2 * R * Math.asin(Math.sqrt(x))) / 1609.34; };

/** The custody decision on a police incident. It works like the hospital transport decision: choose where, confirm, and a suitable vehicle takes them. */
export function CustodyPanel({ g, inc }: { g: any; inc: any }) {
  const [flow, setFlow] = useState<'' | 'choose' | 'confirm'>('');
  const [pick, setPick] = useState('');
  const [rel, setRel] = useState(false);
  if (inc.service !== 'police' || inc.status === 'CLEARED' || !inc.arrest || !inc.custodyState) return null;
  const a = inc.arrest, onScene = g.resources.filter((r: any) => r.incidentId === inc.id && r.status === 'AT SCENE');
  const suites: any[] = (g.stations || []).filter((s: any) => s.code === 'CUSTODY').map((s: any) => {
    const mi = miles(inc.lat, inc.lng, s.lat, s.lng) * 1.35;
    return { ...s, mi, eta: Math.max(2, Math.round((mi * 1.609) / 45 * 60 + 2)), free: (s.cellsTotal ?? 10) - (s.cellsUsed ?? 0) };
  }).sort((x, y) => (y.free >= a.people ? 1 : 0) - (x.free >= a.people ? 1 : 0) || x.mi - y.mi);
  const chosen = suites.find((s) => s.id === pick);
  const who = `${a.people} ${a.people === 1 ? 'person' : 'people'}${a.violent ? ', violent' : ''}`;
  const open = (id?: string) => { setPick(id || ''); setFlow('choose'); };
  const confirm = async () => { const r = await act({ type: 'CUSTODY_CONFIRM', incidentId: inc.id, suiteId: pick }); if (r?.ok) { toast('ok', `Custody at ${r.custody} confirmed.`); setFlow(''); } else toast('error', r?.error || 'Could not confirm custody.'); };
  const release = async () => { const r = await act({ type: 'CUSTODY_RELEASE', incidentId: inc.id }); if (r?.ok) { toast('ok', 'Released on scene. The crew will clear shortly.'); setRel(false); } else toast('error', r?.error || 'Could not release.'); };

  let body: any = null;
  if (inc.custodyState === 'pending') {
    body = (<div className="tp pending">
      <div className="tp-main">
        <div className="tp-title"><Icon n="warn" size={16} /> Custody decision required</div>
        <p>{onScene.length ? onScene.map((r: any) => r.callsign).join(', ') : 'The crew'} {onScene.length > 1 ? 'have' : 'has'} finished at the scene with an arrest. Choose what happens next.</p>
        <div className="tp-facts"><span><b>Arrested</b> {who}</span><span><b>Transport</b> {a.needVan ? 'Needs a Police Van' : 'A car can take them'}</span></div>
      </div>
      <div className="tp-btns"><button className="btn primary big" onClick={() => open()}><Icon n="truck" size={15} /> Take to Custody</button><button className="btn big" onClick={() => setRel(true)}>Release on Scene</button></div>
    </div>);
  } else if (inc.custodyState === 'custody') {
    body = (<div className="tp info">
      <div className="tp-main">
        <div className="tp-title"><Icon n="truck" size={16} /> Custody at {inc.custodyName}</div>
        <p>{inc.conveyingBy ? (['AT CUSTODY', 'BOOKING IN'].includes(inc.status) ? `${inc.conveyingBy} has brought ${who} to custody. They are booked in as cells allow.` : `${inc.conveyingBy} is taking ${who} to custody. The destination is locked during transport.`) : inc.vanRequested ? `${a.violent ? 'A violent arrest' : 'A group'} needs a Police Van. Allocate one from the Dispatch tab.` : 'The crew are securing the prisoner for transport.'}</p>
      </div>
      {!inc.conveyingBy && <div className="tp-btns"><button className="btn" onClick={() => open(inc.custodyId)}>Change Custody Suite</button><button className="btn" onClick={() => setRel(true)}>Release on Scene</button></div>}
    </div>);
  } else if (inc.custodyState === 'release') {
    body = (<div className="tp info"><div className="tp-main"><div className="tp-title"><Icon n="ok" size={16} /> Released on scene</div><p>No further action. The crew will clear shortly.</p></div></div>);
  }
  return (<>
    {body}
    {flow === 'choose' && <Modal wide title="Take to Custody" sub="Step 1 of 2 · Choose the Custody Suite" icon="truck" onClose={() => setFlow('')}
      footer={<><button className="btn" onClick={() => setFlow('')}>Cancel</button><button className="btn primary" disabled={!pick} onClick={() => setFlow('confirm')}>Next: Confirm Custody Suite</button></>}>
      <div className="hp-need"><b>{who}</b> · {a.needVan ? 'needs a Police Van' : 'a car can take them'}</div>
      <div className="hp-list" role="radiogroup" aria-label="Custody Suites">
        {suites.map((s) => (
          <button key={s.id} role="radio" aria-checked={pick === s.id} className={`hp-row ${pick === s.id ? 'on' : ''}`} onClick={() => setPick(s.id)}>
            <div className="hp-main"><div className="hp-name"><b>{s.name}</b>{s.free >= a.people ? <span className="hp-badge good">Cells free</span> : <span className="hp-badge warn">{s.free === 0 ? 'Full' : 'Not enough cells'}</span>}</div></div>
            <div className="hp-side"><b>{s.mi.toFixed(1)} mi · ~{s.eta} min</b><span className="muted small">{s.free} of {s.cellsTotal ?? 10} cells free</span></div>
          </button>))}
        {!suites.length && <p className="empty">You need a Custody Suite. Build one in the Shop.</p>}
      </div>
    </Modal>}
    {flow === 'confirm' && chosen && <Modal wide title="Confirm Custody Suite" sub="Step 2 of 2 · Check the details and confirm" icon="truck" onClose={() => setFlow('')}
      footer={<><button className="btn" onClick={() => setFlow('choose')}>Back</button><button className="btn primary" onClick={confirm}>Confirm Custody Suite</button></>}>
      <div className="hp-confirm">
        <div className="hp-big"><Icon n="pin" size={18} /> <b>{chosen.name}</b></div>
        <div className="kv"><span>Journey</span><b>{chosen.mi.toFixed(1)} mi · about {chosen.eta} min</b></div>
        <div className="kv"><span>Prisoners</span><b>{who}</b></div>
        <div className="kv"><span>Cells</span><b>{chosen.free} of {chosen.cellsTotal ?? 10} free</b></div>
        {chosen.free < a.people && <div className="warnbox"><Icon n="warn" size={16} /><div>There are not enough free cells now. The crew will wait at the suite until cells empty, which keeps the vehicle out of service.</div></div>}
        {a.needVan && <div className="warnbox"><Icon n="warn" size={16} /><div>{a.violent ? 'A violent arrest' : 'A group'} needs a Police Van. If none is on scene, one must be sent before the crew can leave.</div></div>}
      </div>
    </Modal>}
    {rel && <Modal title="Release on scene?" icon="ok" tone="warn" sub="Nobody will be taken to custody." onClose={() => setRel(false)}
      footer={<><button className="btn" onClick={() => setRel(false)}>Cancel</button><button className="btn primary" onClick={release}>Release on Scene</button></>}>
      <p className="sub" style={{ margin: 0 }}>The crew will clear from the incident shortly and be available again.</p>
    </Modal>}
  </>);
}
