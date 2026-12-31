import { useEffect, useRef, useState } from 'react';
import logoUrl from './assets/logo.png';
import './loading.css';

const MODULES = [
  { id: 'calls', name: 'Call Taking', note: 'ECAS triage and caller library' },
  { id: 'stacks', name: 'Incident Stacks', note: 'Priority queues' },
  { id: 'res', name: 'Resources', note: 'Fleet and crews' },
  { id: 'map', name: 'Map and Routing', note: 'Roads and live positions' },
  { id: 'ssp', name: 'SSP', note: 'System status plan' },
  { id: 'hosp', name: 'Hospitals', note: 'Capacity and diverts' },
  { id: 'build', name: 'Buildings', note: 'Stations and addresses' },
  { id: 'eng', name: 'Dispatch Engine', note: 'Clock and simulation' },
];
const STEP = 520, FIRST = 450, FILL = 1300;   // when each card starts, and how long it takes to fill (ms)

const Skyline = () => (
  <svg className="ld-sky" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true">
    {[[0,70,60],[60,110,50],[110,60,70],[180,130,55],[235,90,45],[280,50,80],[360,120,50],[410,80,60],[470,140,55],[525,95,50],[575,60,75],[650,115,55],[705,85,60],[765,135,50],[815,70,70],[885,105,55],[940,55,80],[1020,125,55],[1075,90,60],[1135,115,65]].map(([x, h, w], i) => (
      <g key={i}><rect x={x} y={160 - h} width={w} height={h} fill="#10142b" />
        {Array.from({ length: Math.floor(h / 18) }).map((_, r) => Array.from({ length: Math.max(1, Math.floor(w / 18)) }).map((__, c) => ((i * 7 + r * 3 + c * 5) % 4 === 0) ? <rect key={r + '-' + c} x={x + 7 + c * 16} y={160 - h + 8 + r * 16} width="6" height="7" fill="#f7c948" opacity=".55" /> : null))}
      </g>))}
  </svg>
);

/** Opening screen: animated title, a road with emergency vehicles, and a card for each CAD module as it comes up. */
const PIN_COLS = ['#ef4444', '#f97316', '#f59e0b', '#22c55e', '#38bdf8'];
type Pin = { id: number; x: number; y: number; c: string };

export default function Loading({ ready = false }: { ready?: boolean }) {
  const [t, setT] = useState(0);
  const t0 = useRef(performance.now());
  const [pins, setPins] = useState<Pin[]>([]);
  const pid = useRef(0);
  // Incident markers pop up around the skyline, then clear.
  useEffect(() => {
    const add = () => { const id = ++pid.current; setPins((p) => [...p.slice(-9), { id, x: 4 + Math.random() * 92, y: 6 + Math.random() * 26, c: PIN_COLS[Math.floor(Math.random() * PIN_COLS.length)] }]); setTimeout(() => setPins((p) => p.filter((q) => q.id !== id)), 2600); };
    add(); const t = setInterval(add, 420); return () => clearInterval(t);
  }, []);
  useEffect(() => { let raf = 0; const f = () => { setT(performance.now() - t0.current); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, []);
  // Until the game state has really arrived, nothing goes past 92%.
  const pct = (i: number) => Math.max(0, Math.min(1, (t - FIRST - i * STEP) / FILL)) * (ready ? 1 : 0.92);
  const total = MODULES.reduce((a, _, i) => a + pct(i), 0) / MODULES.length;
  const done = MODULES.filter((_, i) => pct(i) >= 1).length;
  return (
    <div className="boot ld"><Skyline />
      <div className="ld-main">
        <img className="ld-logo" src={logoUrl} alt="" />
        <h1 className="ld-title" aria-label="DispatchX CAD">
          <span className="ld-word">{'DispatchX'.split('').map((c, i) => <span key={i} style={{ animationDelay: `${0.15 + i * 0.09}s` }}>{c}</span>)}</span>
          <span className="ld-cad">CAD</span>
        </h1>
        <div className="ld-sub">UK Dispatch Simulator</div>
        <div className="ld-cards">
          {MODULES.map((m, i) => { const p = pct(i), ok = p >= 1; return (
            <div key={m.id} className={'ld-card' + (ok ? ' ok' : p > 0 ? ' run' : '')} style={{ animationDelay: `${0.5 + i * 0.07}s` }}>
              <div className="ld-ct"><b>{m.name}</b><span className="ld-st">{ok ? '✓ Ready' : p > 0 ? `${Math.round(p * 100)}%` : 'Waiting'}</span></div>
              <div className="ld-cn">{m.note}</div>
              <div className="ld-cb"><i style={{ width: `${p * 100}%` }} /></div>
            </div>); })}
        </div>
        <div className="ld-total"><div className="ld-tb"><i style={{ width: `${total * 100}%` }} /></div><span>{done < MODULES.length ? `Starting modules ${done} of ${MODULES.length}` : ready ? 'All systems ready' : 'Waiting for the dispatch engine…'}</span></div>
      </div>
      <div className="ld-pins" aria-hidden="true">{pins.map((p) => (
        <div key={p.id} className="ld-pin" style={{ left: `${p.x}%`, bottom: `${p.y}vh`, ['--c' as any]: p.c }}><i className="ld-ping" /><i className="ld-ping b" /><b className="ld-dot"><u /></b><s className="ld-stem" /></div>))}</div>
    </div>
  );
}
