import { hasFire, ownedServices } from '../serviceView';
import { act } from '../store';
import { Icon, toast } from '../ui';

const PRESETS: [string, number][] = [['Very quiet', 8], ['Normal', 20], ['Busy', 45], ['Very busy', 80]];
const DEF_PEAKS = [{ from: 17, to: 22, mult: 1.6 }];
const hh = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:00`;
const cfg = (auto: any) => act({ type: 'CALL_CONFIG_SET', patch: { auto } });

function Num({ v, min, max, step = 1, on, w = 64 }: any) {
  return <input type="number" className="numin" style={{ width: w }} min={min} max={max} step={step} value={v} onChange={(e) => { const n = +e.target.value; if (Number.isFinite(n)) on(Math.max(min, Math.min(max, n))); }} />;
}
function Row({ title, hint, on, onChange, children }: any) {
  return (<div className="cv-block"><label className="formrow"><span><b>{title}</b><span className="sub" style={{ display: 'block', margin: 0 }}>{hint}</span></span><input type="checkbox" checked={!!on} onChange={(e) => onChange(e.target.checked)} /></label>{on && <div className="cv-inner">{children}</div>}</div>);
}

/** How many calls arrive, and when. Quiet spells, peak periods and surges. Shared by the call screen and Settings. */
export function CallVolume({ g }: any) {
  const c = g.calls, A = c.auto, m = c.mods || {}, sim = g.clock.sim;
  const peaks: any[] = Array.isArray(A.peaks) ? A.peaks : DEF_PEAKS;
  const Q = { every: [30, 90], len: [10, 25], mult: 0.3, ...(A.quiet || {}) }, S = { every: [40, 90], len: [5, 12], mult: 3, ...(A.surge || {}) };
  const setPeaks = (p: any[]) => cfg({ peaks: p });
  const phase = m.phase || 'Normal', rate = m.rateNow ?? A.callsPerHour;
  const left = (t: number) => (t > sim ? Math.max(1, Math.round((t - sim) / 60000)) : 0);
  const pair = (obj: any, key: 'quiet' | 'surge', field: 'every' | 'len', i: 0 | 1, val: number) => { const cur = [...obj[field]]; cur[i] = val; if (cur[1] < cur[0]) cur[1 - i] = val; cfg({ [key]: { [field]: cur } }); };
  return (<>
    <div className="cv-now">
      <span className={'cv-phase p-' + phase.replace(/\s/g, '').toLowerCase()}>{phase}</span>
      <span>About <b>{rate}</b> calls per hour right now</span>
      {m.surgeUntil > sim && <span className="muted">Surge ends in about {left(m.surgeUntil)} min</span>}
      {m.quietUntil > sim && <span className="muted">Quiet spell ends in about {left(m.quietUntil)} min</span>}
    </div>
    <div className="cv-block">
      <div className="formrow"><span><b>Normal call volume</b><span className="sub" style={{ display: 'block', margin: 0 }}>Calls per hour of game time, before any peak, quiet spell or surge.</span></span><b className="mono">{A.callsPerHour} / hour</b></div>
      <input type="range" min={2} max={120} value={A.callsPerHour} style={{ width: '100%' }} onChange={(e) => cfg({ callsPerHour: +e.target.value })} />
      <div className="cv-presets">{PRESETS.map(([n, v]) => <button key={n} className={'btn small' + (A.callsPerHour === v ? ' primary' : '')} onClick={() => cfg({ callsPerHour: v })}>{n} ({v})</button>)}</div>
    </div>

    <Row title="Peak periods" hint="Busy times of day, when call volume is multiplied." on={A.eveningPeaks} onChange={(x: boolean) => cfg({ eveningPeaks: x })}>
      {peaks.map((p, i) => (
        <div className="cv-line" key={i}>
          <span>From</span><select value={p.from} onChange={(e) => setPeaks(peaks.map((q, j) => (j === i ? { ...q, from: +e.target.value } : q)))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hh(h)}</option>)}</select>
          <span>to</span><select value={p.to} onChange={(e) => setPeaks(peaks.map((q, j) => (j === i ? { ...q, to: +e.target.value } : q)))}>{Array.from({ length: 25 }, (_, h) => <option key={h} value={h}>{hh(h)}</option>)}</select>
          <span>volume ×</span><Num v={p.mult} min={1.1} max={5} step={0.1} on={(n: number) => setPeaks(peaks.map((q, j) => (j === i ? { ...q, mult: Math.round(n * 10) / 10 } : q)))} />
          <button className="btn small" disabled={peaks.length <= 1} onClick={() => setPeaks(peaks.filter((_, j) => j !== i))}>Remove</button>
        </div>))}
      <button className="btn small" disabled={peaks.length >= 4} onClick={() => setPeaks([...peaks, { from: 8, to: 10, mult: 1.4 }])}>Add a peak period</button>
    </Row>

    <Row title="Quiet spells" hint="Short, random lulls when far fewer calls come in." on={A.quietSpells} onChange={(x: boolean) => cfg({ quietSpells: x })}>
      <div className="cv-line"><span>Call volume drops to</span><Num v={Math.round(Q.mult * 100)} min={5} max={90} on={(n: number) => cfg({ quiet: { mult: n / 100 } })} /><span>% of normal</span></div>
      <div className="cv-line"><span>Lasts</span><Num v={Q.len[0]} min={1} max={120} on={(n: number) => pair(Q, 'quiet', 'len', 0, n)} /><span>to</span><Num v={Q.len[1]} min={1} max={120} on={(n: number) => pair(Q, 'quiet', 'len', 1, n)} /><span>minutes</span></div>
      <div className="cv-line"><span>Happens every</span><Num v={Q.every[0]} min={5} max={480} on={(n: number) => pair(Q, 'quiet', 'every', 0, n)} /><span>to</span><Num v={Q.every[1]} min={5} max={480} on={(n: number) => pair(Q, 'quiet', 'every', 1, n)} /><span>minutes</span></div>
    </Row>

    <Row title="Surges" hint="Sudden bursts of calls, like a major road accident or bad weather." on={A.surges} onChange={(x: boolean) => cfg({ surges: x })}>
      <div className="cv-line"><span>Call volume rises to</span><Num v={S.mult} min={1.5} max={10} step={0.5} on={(n: number) => cfg({ surge: { mult: n } })} /><span>× normal</span></div>
      <div className="cv-line"><span>Lasts</span><Num v={S.len[0]} min={1} max={120} on={(n: number) => pair(S, 'surge', 'len', 0, n)} /><span>to</span><Num v={S.len[1]} min={1} max={120} on={(n: number) => pair(S, 'surge', 'len', 1, n)} /><span>minutes</span></div>
      <div className="cv-line"><span>Happens every</span><Num v={S.every[0]} min={5} max={480} on={(n: number) => pair(S, 'surge', 'every', 0, n)} /><span>to</span><Num v={S.every[1]} min={5} max={480} on={(n: number) => pair(S, 'surge', 'every', 1, n)} /><span>minutes</span></div>
    </Row>

    {ownedServices(g).includes('police') && <div className="cv-block"><div className="formrow"><span><b>Police incident</b><span className="sub" style={{ display: 'block', margin: 0 }}>Police incidents become ready-made incidents with Auto Call Taking. This makes one straight away. Police call taking comes in a later stage.</span></span><button className="btn small" onClick={async () => { const r = await act({ type: 'POLICE_SPAWN' }); toast(r.ok ? 'ok' : 'warn', r.ok ? 'A police incident has been created.' : r.error || 'No police incident could be created.'); }}><Icon n="shield" size={13} /> Create a police incident now</button></div></div>}
    {hasFire(g) && <div className="cv-block"><div className="formrow"><span><b>Fire incident</b><span className="sub" style={{ display: 'block', margin: 0 }}>Fire calls ring in alongside ambulance calls when calls are automatic, and become ready-made incidents with Auto Call Taking. These make one straight away.</span></span><button className="btn small" onClick={async () => { const r = await act({ type: 'FIRE_SPAWN' }); toast(r.ok ? 'ok' : 'warn', r.ok ? 'A fire incident has been created.' : r.error || 'No fire incident could be created.'); }}><Icon n="flame" size={13} /> Create a fire incident now</button><button className="btn small" style={{ marginLeft: 8 }} onClick={async () => { const r = await act({ type: 'CALL_GENERATE', service: 'fire' }); toast(r.ok ? 'ok' : 'warn', r.ok ? 'A fire call is ringing.' : 'No fire call could ring just now.'); }}><Icon n="phone" size={13} /> Ring a fire call now</button></div></div>}
    <div className="cv-block"><div className="formrow"><span><b>Start one now</b><span className="sub" style={{ display: 'block', margin: 0 }}>Try a surge or a quiet spell straight away, whatever the switches above say.</span></span></div>
      <div className="cv-presets">
        <button className="btn small" onClick={async () => { await act({ type: 'CALL_EVENT', kind: 'surge' }); toast('ok', 'A surge has started.'); }}><Icon n="flame" size={13} /> Start a surge</button>
        <button className="btn small" onClick={async () => { await act({ type: 'CALL_EVENT', kind: 'quiet' }); toast('ok', 'A quiet spell has started.'); }}>Start a quiet spell</button>
        <button className="btn small" disabled={phase !== 'Surge' && phase !== 'Quiet spell'} onClick={() => act({ type: 'CALL_EVENT', kind: 'end' })}>End it</button>
      </div></div>
  </>);
}

export function AutoTakingToggle({ g }: any) {
  const on = !!g.calls.autoTaking;
  return (<label className="formrow"><span><b>Auto Call Taking</b><span className="sub" style={{ display: 'block', margin: 0 }}>Calls are taken and triaged for you, correctly, and arrive as incidents on the unallocated stack. You only allocate and dispatch. Per-call credits are still paid.</span></span>
    <input type="checkbox" checked={on} onChange={(e) => act({ type: 'CALL_CONFIG_SET', patch: { autoTaking: e.target.checked } })} /></label>);
}
