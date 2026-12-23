import { useEffect, useRef, useState } from 'react';

// A self-contained practice call for the onboarding tutorial. It never touches your save.
type Line = { who: 'caller' | 'you'; text: string };
const QS = [
  { id: 'addr', key: true, q: 'What is the address of the emergency?', a: '14 Church Road, Dartford. Please hurry!' },
  { id: 'what', key: false, q: 'Tell me exactly what happened.', a: 'My husband just collapsed in the kitchen. He is grey and he is not moving.' },
  { id: 'cons', key: true, q: 'Is he awake and talking to you?', a: 'No, his eyes are shut and he will not answer me.' },
  { id: 'breath', key: true, q: 'Is he breathing normally?', a: 'No, he is making gasping noises, it is not normal breathing.' },
  { id: 'hist', key: false, q: 'Can you list all of his medical history?', a: 'I do not know, I do not have time for that! Please send someone!' },
];
const CATS = [
  { n: 1, t: 'Category 1', d: 'Life-threatening: cardiac arrest, not breathing, severe bleeding', mins: 7 },
  { n: 2, t: 'Category 2', d: 'Serious: chest pain, stroke, major trauma that is stable', mins: 18 },
  { n: 3, t: 'Category 3', d: 'Urgent: a problem that needs treatment but is not an immediate threat', mins: 120 },
  { n: 4, t: 'Category 4', d: 'Less urgent: could be advised or referred elsewhere', mins: 180 },
];
const UNITS = [
  { id: '647 (DCA)', status: 'AVAILABLE', eta: 6, x: 105, y: 150, note: 'Free and the quickest' },
  { id: '712 (DCA)', status: 'MOBILE', eta: 3, x: 240, y: 70, note: 'Already on another call' },
  { id: '835 (DCA)', status: 'AVAILABLE', eta: 12, x: 60, y: 40, note: 'Free, but far away' },
];

export default function Practice({ onDone }: { onDone: (hints: number) => void }) {
  const [stage, setStage] = useState<'ring' | 'call' | 'cat' | 'dispatch' | 'done'>('ring');
  const [lines, setLines] = useState<Line[]>([]); const [asked, setAsked] = useState<string[]>([]);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null); const [wrong, setWrong] = useState(0);
  const [sent, setSent] = useState<string>(''); const [pos, setPos] = useState(0); const [st, setSt] = useState('ALLOCATED');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: 99999, behavior: 'smooth' }); }, [lines]);
  const answer = () => { setStage('call'); setLines([{ who: 'you', text: 'Ambulance service, what is the address of the emergency?' }, { who: 'caller', text: 'Please help, my husband has collapsed!' }]); };
  const ask = (q: typeof QS[number]) => { if (asked.includes(q.id)) return; setAsked([...asked, q.id]); setLines((l) => [...l, { who: 'you', text: q.q }, { who: 'caller', text: q.a }]); };
  const keyDone = QS.filter((q) => q.key).every((q) => asked.includes(q.id));
  const cat = (n: number) => { if (n === 1) { setFb({ ok: true, text: 'Correct. Not breathing normally and unresponsive is a Category 1. The target is a first arrival within 7 minutes.' }); setTimeout(() => { setFb(null); setStage('dispatch'); }, 1700); } else { setWrong((w) => w + 1); setFb({ ok: false, text: n < 1 ? '' : 'Not quite. Unconscious and not breathing normally is life-threatening, so it is Category 1.' }); } };
  const send = (id: string) => {
    const u = UNITS.find((x) => x.id === id)!;
    if (id !== '647 (DCA)') { setWrong((w) => w + 1); setFb({ ok: false, text: u.status !== 'AVAILABLE' ? `${id} is already on another incident. Pick a vehicle that is free.` : `${id} is free but ${u.eta} minutes away, outside the 7 minute target. Is there a closer one?` }); return; }
    setFb(null); setSent(id); setSt('ALLOCATED'); setPos(0);
    setTimeout(() => setSt('MOBILE'), 900); let p = 0; const iv = setInterval(() => { p += 0.04; setPos(Math.min(1, p)); if (p >= 1) { clearInterval(iv); setSt('AT SCENE'); setTimeout(() => setStage('done'), 900); } }, 80);
  };
  const stages = ['ring', 'call', 'cat', 'dispatch'];
  return (
    <div className="prac">
      <div className="pr-steps">{['Answer', 'Assess', 'Categorise', 'Dispatch'].map((t, i) => <span key={t} className={stages.indexOf(stage) === i ? 'on' : stages.indexOf(stage) > i || stage === 'done' ? 'done' : ''}>{i + 1}. {t}</span>)}</div>
      {stage === 'ring' && <div className="pr-ring"><div className="pr-phone"><i /><i /><i />☎</div><h3>Incoming 999 call</h3><p>This is a practice call. Nothing here affects your game.</p><button className="au-go pr-btn" onClick={answer}>Answer call</button></div>}
      {stage === 'call' && <div className="pr-call">
        <div className="pr-chat" ref={box}>{lines.map((l, i) => <div key={i} className={'pr-l ' + l.who}><span>{l.who === 'you' ? 'You' : 'Caller'}</span>{l.text}</div>)}</div>
        <div className="pr-qs"><div className="pr-h">Ask the caller. Get the address, and check consciousness and breathing.</div>
          {QS.map((q) => <button key={q.id} disabled={asked.includes(q.id)} className={asked.includes(q.id) ? 'asked' : ''} onClick={() => ask(q)}>{q.q}{asked.includes(q.id) && q.key ? <b> ✓</b> : null}</button>)}
          <button className="au-go pr-btn" disabled={!keyDone} onClick={() => setStage('cat')}>{keyDone ? 'Finish assessment' : 'Ask the 3 key questions first'}</button></div>
      </div>}
      {stage === 'cat' && <div className="pr-cat"><div className="pr-det"><b>ECAS determinant</b>Unresponsive, not breathing normally</div><h3>Choose the category</h3>
        {CATS.map((c) => <button key={c.n} className={'pr-c c' + c.n} onClick={() => cat(c.n)}><b>{c.t}</b><span>{c.d}</span><i>{c.mins} min target</i></button>)}
        {fb && <div className={'pr-fb ' + (fb.ok ? 'ok' : 'no')}>{fb.text}</div>}</div>}
      {stage === 'dispatch' && <div className="pr-disp">
        <svg viewBox="0 0 320 200" className="pr-map">
          <rect width="320" height="200" rx="14" fill="#10142c" />{[40, 100, 160, 220, 280].map((x) => <line key={x} x1={x} y1="0" x2={x} y2="200" stroke="#232b52" strokeWidth="9" />)}{[30, 90, 150, 190].map((y) => <line key={y} x1="0" y1={y} x2="320" y2={y} stroke="#232b52" strokeWidth="9" />)}
          <rect x="165" y="95" width="50" height="45" fill="#0f3226" opacity=".7" />
          {sent && (() => { const u = UNITS[0]; const ix = 220, iy = 90; return <path d={`M${u.x} ${u.y} H${u.x + (ix - u.x)} V${iy}`} stroke="#4ade80" strokeWidth="3" fill="none" strokeDasharray="6 4" />; })()}
          <g transform="translate(220 90)"><circle r="14" fill="#8b5cf6" opacity=".25"><animate attributeName="r" values="8;22" dur="1.6s" repeatCount="indefinite" /><animate attributeName="opacity" values=".5;0" dur="1.6s" repeatCount="indefinite" /></circle><circle r="7" fill="#8b5cf6" stroke="#fff" strokeWidth="2" /><text y="-14" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">C1 · Cardiac arrest</text></g>
          {UNITS.map((u) => { const me = sent === u.id; const x = me ? u.x + (220 - u.x) * Math.min(1, pos * 2) : u.x, y = me ? (pos < 0.5 ? u.y : u.y + (90 - u.y) * ((pos - 0.5) * 2)) : u.y; return <g key={u.id} transform={`translate(${x} ${y})`}><circle r="6" fill={u.status === 'AVAILABLE' ? '#4ade80' : '#f59e0b'} stroke="#fff" strokeWidth="1.5" /><text y="-10" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff">{u.id}</text></g>; })}
        </svg>
        <div className="pr-units"><div className="pr-h">{sent ? `${sent} is ${st}` : 'Allocate the best vehicle for a Category 1.'}</div>
          {UNITS.map((u) => <button key={u.id} disabled={!!sent} className={sent === u.id ? 'asked' : ''} onClick={() => send(u.id)}><b>{u.id}</b><span className={'stchip ' + u.status}>{u.status}</span><i>{u.eta} min away</i></button>)}
          {fb && <div className={'pr-fb ' + (fb.ok ? 'ok' : 'no')}>{fb.text}</div>}</div>
      </div>}
      {stage === 'done' && <div className="pr-ring"><div className="pr-tick">✓</div><h3>Practice complete</h3><p>You took the call, assessed it, set Category 1 and sent the quickest free ambulance. {wrong === 0 ? 'No mistakes at all.' : `You had ${wrong} wrong ${wrong === 1 ? 'try' : 'tries'} along the way, which is normal.`}</p><button className="au-go pr-btn" onClick={() => onDone(wrong)}>Continue</button></div>}
    </div>
  );
}
