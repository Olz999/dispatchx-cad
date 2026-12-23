import { mmss } from '../store';
import './shiftend.css';

export type Summary = { operatorId: string; name: string; role: string; desk: number | null; startedAt: number; endedAt: number; stats: Record<string, number>; credits: number };

const num = (n: number) => Math.round(n).toLocaleString('en-GB');
const hm = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };

/** Works out what happened this shift from the totals at sign on and the totals now. */
export function buildSummary(g: any): Summary {
  const o = g.operator, sh = o.shift || {}, b = sh.base || {}, st = g.stats || {}, d = (k: string) => Math.max(0, (st[k] || 0) - (b[k] || 0));
  const respN = d('respCount'), respSum = d('respTotal');
  const judged = d('targetsMet') + d('targetsMissed');
  return {
    operatorId: o.id, name: o.name, role: o.role || 'Call Taker and Dispatcher', desk: sh.desk || null, startedAt: sh.signedOnAt || Date.now(), endedAt: Date.now(), credits: g.credits,
    stats: { calls: d('callsHandled'), completed: d('completed'), conveyed: d('conveyed'), notConveyed: d('notConveyed'), met: d('targetsMet'), missed: d('targetsMissed'), pct: judged ? Math.round((d('targetsMet') / judged) * 100) : -1, avgResp: respN ? respSum / respN : -1, earned: d('earned'), abandoned: d('callsAbandoned') },
  };
}

export default function ShiftSummaryScreen({ s, onClose }: { s: Summary; onClose: () => void }) {
  const x = s.stats;
  const tiles: [string, string, string?][] = [
    ['Calls handled', num(x.calls)],
    ['Incidents completed', num(x.completed)],
    ['Patients taken to hospital', num(x.conveyed)],
    ['Treated or discharged on scene', num(x.notConveyed)],
    ['Targets met', x.pct < 0 ? 'n/a' : `${x.pct}%`, x.pct < 0 ? 'No targets judged' : `${x.met} met, ${x.missed} missed`],
    ['Average response', x.avgResp < 0 ? 'n/a' : mmss(x.avgResp), 'First vehicle on scene'],
    ['Credits earned', `+${num(x.earned)}`],
    ['Credit balance', num(s.credits)],
  ];
  const when = (t: number) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="es">
      <div className="es-card">
        <div className="es-top"><span className="es-tick">✓</span><div><h1>Shift complete</h1><p>Operator {s.operatorId}{s.desk ? ` · Desk ${s.desk}` : ''} · {s.role}</p></div></div>
        <div className="es-time"><div><small>Signed on</small><b>{when(s.startedAt)}</b></div><div><small>Signed off</small><b>{when(s.endedAt)}</b></div><div><small>Shift length</small><b>{hm(s.endedAt - s.startedAt)}</b></div></div>
        <div className="es-grid">{tiles.map(([k, v, sub]) => <div key={k} className="es-tile"><small>{k}</small><b>{v}</b>{sub ? <i>{sub}</i> : null}</div>)}</div>
        <div className="es-foot"><span>Your progress is saved automatically.</span><button className="es-close" autoFocus onClick={onClose}>Close application</button></div>
      </div>
    </div>
  );
}
