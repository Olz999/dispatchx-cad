import { useEffect, useMemo, useState } from 'react';
import { act } from '../store';
import { AuthScene } from './AuthScene';
import { Field, Ic } from './Auth';
import logoUrl from '../assets/logo.png';
import './flow.css';

const ROLES: { id: string; title: string; sub: string; ic: 'phone' | 'dispatch' | 'both' }[] = [
  { id: 'Call Taker', title: 'Call Taker', sub: 'Answer 999 calls, triage with ECAS and create incidents.', ic: 'phone' },
  { id: 'Dispatcher', title: 'Dispatcher', sub: 'Allocate and manage resources on the incident stacks.', ic: 'dispatch' },
  { id: 'Call Taker and Dispatcher', title: 'Both', sub: 'Take the calls and send the crews. The full control room.', ic: 'both' },
];
const CHECKS = [
  'My headset is connected and working',
  'My screens and workspace layout are ready',
  'I have read the shift briefing',
];
const OTHERS = ['OP 4417', 'OP 3068', 'OP 5921', 'OP 2240', 'OP 6703', 'OP 1188', 'OP 7352', 'OP 4096'];
const DESKS = 12;

const arr = (x: any): any[] => Array.isArray(x) ? x : Object.values(x || {});
export const ukTime = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour12: false });
const ukDate = () => new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
function useClock() { const [t, setT] = useState(ukTime()); useEffect(() => { const i = setInterval(() => setT(ukTime()), 1000); return () => clearInterval(i); }, []); return t; }

export default function ShiftSignOn({ g, expectedId, name, reduceMotion, onDone }: { g: any; expectedId: string; name: string; reduceMotion?: boolean; onDone: () => void }) {
  const clock = useClock();
  const [id, setId] = useState(''), [hint, setHint] = useState(false), [idTouched, setIdTouched] = useState(false);
  const [role, setRole] = useState<string>(ROLES.find((r) => r.id === g.operator?.role)?.id || 'Call Taker and Dispatcher');
  const lastDesk = (() => { try { return Number(localStorage.getItem('vc-last-desk')) || 0; } catch { return 0; } })();
  const [desk, setDesk] = useState(0);
  const [checks, setChecks] = useState<boolean[]>(CHECKS.map(() => false));
  const [radio, setRadio] = useState<'idle' | 'run' | 'ok'>('idle'), [pct, setPct] = useState(0);
  const [phase, setPhase] = useState<'form' | 'done'>('form'), [busy, setBusy] = useState(false);

  // Some desks are already taken by other (fictional) operators. The same ones for the whole day.
  const taken = useMemo(() => {
    const day = Math.floor(Date.now() / 864e5), m = new Map<number, string>(); let s = day * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    while (m.size < 5) { const d = 1 + Math.floor(rnd() * DESKS); if (!m.has(d)) m.set(d, OTHERS[Math.floor(rnd() * OTHERS.length)]); }
    return m;
  }, []);
  useEffect(() => { if (!desk) { const d = [lastDesk, ...Array.from({ length: DESKS }, (_, i) => i + 1)].find((x) => x && !taken.has(x)); if (d) setDesk(d); } }, []);

  useEffect(() => {
    if (radio !== 'run') return; let p = 0; const i = setInterval(() => { p += 7 + Math.random() * 9; if (p >= 100) { clearInterval(i); setPct(100); setRadio('ok'); setChecks((c) => c.map((v, k) => k === 2 ? true : v)); } else setPct(p); }, 140);
    return () => clearInterval(i);
  }, [radio]);

  const idOk = id.trim() === expectedId, idErr = idTouched && id.trim() && !idOk ? 'That is not your Operator ID.' : '';
  const open = g.incidents.filter((i: any) => i.status !== 'CLEARED').length, free = g.resources.filter((r: any) => (r.service || 'ambulance') === 'ambulance' && ['AVAILABLE', 'AT POST', 'TO POST', 'CLEAR'].includes(r.status)).length;
  const calls = arr(g.calls?.queue).filter((c: any) => c.state === 'ringing' || c.state === 'active').length;
  const ready = idOk && !!desk && checks.every(Boolean);
  const missing = !idOk ? 'Enter your Operator ID' : !desk ? 'Choose a desk' : !checks.every(Boolean) ? 'Complete the checklist' : '';

  const signOn = async () => {
    if (!ready || busy) return; setBusy(true);
    await act({ type: 'SIGN_ON', role, desk }); try { localStorage.setItem('vc-last-desk', String(desk)); } catch { /* ignore */ }
    setPhase('done'); setTimeout(onDone, reduceMotion ? 700 : 2100);
  };

  return (
    <div className="so">
      <div className="so-bg"><AuthScene still={!!reduceMotion} /><div className="so-veil" /></div>
      {phase === 'form' ? (
        <div className="so-card">
          <div className="so-head">
            <div className="so-brand"><img src={logoUrl} alt="" /><div><b>DispatchX</b><span>CAD</span></div></div>
            <div className="so-title"><h1>Shift sign on</h1><p>Sign on to take your place in the control room</p></div>
            <div className="so-clock"><b>{clock}</b><span>{ukDate()}</span></div>
          </div>
          <div className="so-body">
            <div className="so-main">
              <section>
                <h3><i>1</i>Confirm who you are</h3>
                <Field icon="id" label="Operator ID" value={id} onChange={(v) => { setId(v.replace(/\D/g, '')); setIdTouched(true); }} max={8} inputMode="numeric" mono error={idErr} ok={idOk ? `Welcome, ${name}` : ''} focus />
                {hint && !idOk && <div className="so-idhint">Your Operator ID is <b className="mono">{expectedId}</b></div>}
                {!idOk && !hint && <button className="au-link so-hint" onClick={() => setHint(true)}>I have forgotten my Operator ID</button>}
              </section>
              <section>
                <h3><i>2</i>Choose your role</h3>
                <div className="so-roles">{ROLES.map((r) => (
                  <button key={r.id} className={'so-role' + (role === r.id ? ' on' : '')} onClick={() => setRole(r.id)}>
                    <span className="so-ic">{r.ic === 'phone' ? '☎' : r.ic === 'dispatch' ? '➤' : '☎➤'}</span><b>{r.title}</b><span>{r.sub}</span>
                  </button>))}</div>
              </section>
              <section>
                <h3><i>3</i>Take a desk</h3>
                <div className="so-desks">{Array.from({ length: DESKS }, (_, i) => i + 1).map((d) => { const t = taken.get(d); return (
                  <button key={d} disabled={!!t} className={'so-desk' + (desk === d ? ' on' : '') + (t ? ' taken' : '')} onClick={() => setDesk(d)} title={t ? `In use by ${t}` : `Desk ${d}`}>
                    <span className="so-mon"><i /><i /></span><b>{d}</b><span>{t || (desk === d ? 'Your desk' : 'Free')}</span></button>); })}</div>
              </section>
              <section>
                <h3><i>4</i>Pre-shift checks</h3>
                <div className="so-checks">
                  {CHECKS.map((c, i) => i === -1 ? (
                    <div key={i} className={'so-radio' + (radio === 'ok' ? ' ok' : '')}>
                      <label className="au-chk"><input type="checkbox" checked={checks[i]} onChange={(e) => setChecks((a) => a.map((v, k) => k === i ? e.target.checked : v))} /><i><Ic n="check" /></i>{c}</label>
                      <button className="so-test" disabled={radio === 'run'} onClick={() => { setPct(0); setRadio('run'); }}>{radio === 'run' ? `Testing ${Math.floor(pct)}%` : radio === 'ok' ? 'Test passed' : 'Run system check'}</button>
                    </div>
                  ) : <label key={i} className="au-chk"><input type="checkbox" checked={checks[i]} onChange={(e) => setChecks((a) => a.map((v, k) => k === i ? e.target.checked : v))} /><i><Ic n="check" /></i>{c}</label>)}
                </div>
              </section>
            </div>
            <aside className="so-side">
              <div className="so-brief">
                <div className="so-bh">SHIFT BRIEFING</div>
                <div className="so-stats"><div><b>{free}</b><span>vehicles available</span></div><div><b>{g.resources.filter((r: any) => (r.service || 'ambulance') === 'ambulance').length}</b><span>on shift</span></div><div><b>{open}</b><span>open incidents</span></div><div><b>{calls}</b><span>calls waiting</span></div></div>
                <ul>
                  <li>{g.calls?.autoTaking ? 'Auto Call Taking is on. Calls arrive already triaged.' : g.calls?.mode === 'auto' ? 'Calls arrive automatically.' : 'Calls arrive manually. Press Generate or wait for them to ring.'}</li>
                  <li>Category 1 target: first arrival within {Math.round((g.rules?.targets?.[1] || 420) / 60)} minutes.</li>
                  <li>Category 2 target: {Math.round((g.rules?.targets?.[2] || 1080) / 60)} minutes.</li>
                  <li>{g.settings?.c1Auto?.enabled ? 'C1 Auto Allocation is on.' : 'C1 Auto Allocation is off. You allocate every call yourself.'}</li>
                </ul>
              </div>
              <div className="so-sum"><div><span>Operator</span><b>{name}</b></div><div><span>Role</span><b>{role === 'Call Taker and Dispatcher' ? 'Both' : role}</b></div><div><span>Desk</span><b>{desk || '–'}</b></div></div>
              <button className="au-go" disabled={!ready || busy} onClick={signOn}>Sign on <Ic n="arrow" /></button>
              <div className="so-miss">{missing}</div>
            </aside>
          </div>
        </div>
      ) : (
        <div className="so-done"><div className="so-tick"><Ic n="check" /></div><h2>Signed on</h2><p>{name} · {role === 'Call Taker and Dispatcher' ? 'Call Taker and Dispatcher' : role} · Desk {desk}</p><span>{ukTime()}</span></div>
      )}
    </div>
  );
}
