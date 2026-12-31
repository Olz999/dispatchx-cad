import { catName } from '../themes';
import { useEffect, useState } from 'react';
import { act, mmss, useTicker, fmtClock } from '../store';
import Ecas from './Ecas';
import { hasFire } from '../serviceView';
import { Icon, openIncident } from '../ui';
import { CallVolume, AutoTakingToggle } from './CallVolume';

function Callback({ g, call, onClose }: any) {
  const inc = g.incidents.find((i: any) => i.id === call.callback.incidentId);
  return (
    <div className="page"><div className="card" style={{ maxWidth: 640 }}>
      <h2><Icon n="phone" size={16} /> Caller ringing back</h2>
      <p className="sub">Incident <b className="mono">{call.callback.incidentId}</b>{inc ? ` · ${inc.complaint} · ${catName(inc.category)}` : ''}</p>
      <div className="ecas-msgs"><div className="msg caller"><span>{call.callback.text}</span></div></div>
      <p className="muted small" style={{ marginTop: 10 }}>Log the update on the incident so the dispatcher can see it.{call.callback.worse ? ' The patient is getting worse, so the Category will be raised.' : ''}{call.callback.fix ? ' The house number will be corrected on the incident.' : ''}</p>
      <div className="row" style={{ marginTop: 10 }}><button className="btn primary" onClick={async () => { await act({ type: 'CALL_CB_DONE', id: call.id }); onClose(); }}>Log update &amp; end call</button></div>
    </div></div>
  );
}

let lastOpen: string | null = null;

export default function Calls({ g }: { g: any }) {
  useTicker();
  const c = g.calls; const now = Date.now();
  const [open, setOpenState] = useState<string | null>(lastOpen);
  const setOpen = (id: string | null) => { lastOpen = id; setOpenState(id); };
  useEffect(() => { const h = (e: any) => setOpen(e.detail); window.addEventListener('vc-open-call', h); return () => window.removeEventListener('vc-open-call', h); }, []);
  const hist = { show: true, count: 10, ...(g.settings.callHistory || {}) };
  const openCall = open ? c.queue.find((x: any) => x.id === open && x.state === 'active') : null;
  if (openCall && openCall.callback) return <Callback g={g} call={openCall} onClose={() => setOpen(null)} />;
  if (openCall) return <Ecas g={g} id={open} onClose={() => setOpen(null)} />;
  return (
    <div className="page">
      <div className="row between">
        <div><h1>Emergency Call Assessment System: 999</h1><p className="sub">Eligible services: Ambulance{hasFire(g) ? ', Fire' : ''}</p></div>
        <div className="seg" style={c.autoTaking ? { display: 'none' } : undefined}>
          {['manual', 'auto'].map((m) => (
            <button key={m} className={c.mode === m ? 'on' : ''} onClick={() => act({ type: 'CALL_MODE_SET', mode: m })}>{m === 'manual' ? 'Manual' : 'Auto'}</button>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Call generation</h2>
        <AutoTakingToggle g={g} />
        {c.autoTaking ? (
          <div style={{ marginTop: 12 }}>
            <div className="row" style={{ marginBottom: 12 }}><button className="btn primary" onClick={() => act({ type: 'CALL_GENERATE' })}>Generate an incident now</button></div>
            <CallVolume g={g} />
          </div>
        ) : (<>
          {c.mode === 'manual' ? (
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn primary" onClick={() => act({ type: 'CALL_GENERATE' })}>Generate call</button>
              <label className="check"><input type="checkbox" checked={c.backgroundAuto} onChange={(e) => act({ type: 'CALL_CONFIG_SET', patch: { backgroundAuto: e.target.checked } })} />Also generate calls automatically in the background</label>
            </div>
          ) : null}
          {(c.mode === 'auto' || c.backgroundAuto) && <div style={{ marginTop: 12 }}><CallVolume g={g} /></div>}
        </>)}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Incoming 999 queue</h2>
        {c.queue.length === 0 && <p className="empty">{c.autoTaking ? 'Auto Call Taking is on. New incidents go straight to the unallocated stack on Incident Stacks.' : <>No calls waiting. {c.mode === 'manual' ? 'Generate a call to begin.' : 'Calls will arrive automatically.'}</>}</p>}
        {c.queue.map((call: any) => {
          const secs = (now - call.createdAt) / 1000;
          return (
            <div key={call.id} className={`queue-block${call.state === 'ringing' ? ' ringing' : ''}`}>
              <div className="queue-row">
                <span className={`status ${call.state}`}>{call.state === 'ringing' ? 'Ringing' : 'Active'}</span>
                <span className="mono">{call.number}</span>{call.callback && <span className="tag">Callback · {call.callback.incidentId}</span>}
                <span className="mono muted">{call.state === 'ringing' ? `${mmss(secs)} of ${mmss(c.ringTimeoutSec)}` : mmss(secs)}</span>
                <span className="spacer" />
                {call.state === 'ringing' && <button className="btn primary" onClick={async () => { await act({ type: 'CALL_ANSWER', id: call.id }); setOpen(call.id); }}>Answer</button>}
                {call.state === 'active' && <button className="btn primary" onClick={() => setOpen(call.id)}>Open call</button>}
                <button className="btn danger" onClick={() => act({ type: 'CALL_DROP', id: call.id })}>Abandon</button>
              </div>
            </div>
          );
        })}
      </div>
      {hist.show && <div className="card" style={{ marginTop: 16 }}>
        <h2>Recent calls</h2>
        {!(c.history || []).length && <p className="empty">No calls handled yet this shift.</p>}
        {(c.history || []).slice(0, hist.count).map((h: any) => (
          <div key={h.id} className="queue-row"><span className="mono muted">{fmtClock(h.at, g.settings.timeFormat === '24h')}</span><span className="mono">{h.number}</span>
            <span className={`tag ${h.outcome.startsWith('Abandoned') ? 'bad' : ''}`}>{h.outcome}</span>{h.nature && <span className="muted">{h.nature}</span>}
            {h.incidentId && <a href="#/stacks" className="mono" onClick={(e) => { e.preventDefault(); openIncident(h.incidentId); }}>{h.incidentId}</a>}</div>))}
      </div>}
    </div>
  );
}
