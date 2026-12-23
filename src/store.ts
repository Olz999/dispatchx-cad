import { useEffect, useState, useSyncExternalStore } from 'react';

// Mirrors the shared game state held by the Electron main process.
let state: any = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

if (window.api) {
  window.api.getState().then((s: any) => { state = s; emit(); });
  window.api.onState((s: any) => { state = s; emit(); });
}

export const getState = () => state;
/** Time zone used to display clock times. The game itself still runs on UK time. */
export const TZ = () => (state as any)?.settings?.userPrefs?.tz || 'Europe/London';
export const useGame = (): any =>
  useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => state);

export const act = (action: any) => window.api.act(action);

// Game time. Runs in real time.
export const simNow = (g: any) => g.clock.paused ? g.clock.sim : g.clock.sim + (Date.now() - g.clock.real) ;

export function useTicker(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(t); }, [ms]);
}

export const mmss = (sec: number) => {
  const neg = sec < 0; const s = Math.abs(Math.floor(sec));
  return (neg ? '-' : '') + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};
export const hhmmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
export const fmtClock = (t: number, h24 = true, secs = true) =>
  new Date(t).toLocaleTimeString('en-GB', { timeZone: TZ(), hour12: !h24, hour: '2-digit', minute: '2-digit', ...(secs ? { second: '2-digit' } : {}) });

export const STACKS = [
  { key: 'unallocated', label: 'Unallocated', statuses: ['UNALLOCATED'], empty: 'No unallocated incidents' },
  { key: 'allocated', label: 'Allocated', statuses: ['ALLOCATED'], empty: 'No vehicles are on their way' },
  { key: 'onscene', label: 'On scene', statuses: ['ON SCENE'], empty: 'No incidents with a vehicle on scene' },
  { key: 'conveying', label: 'Conveying', statuses: ['CONVEYING'], empty: 'No patients are being conveyed' },
  { key: 'hospital', label: 'At hospital', statuses: ['AT HOSPITAL'], empty: 'No vehicles are at hospital' },
  { key: 'closed', label: 'Closed', statuses: ['CLEARED'], empty: 'Nothing closed recently' },
];

export const fmtBytes = (n: number) => n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : n >= 1e3 ? Math.round(n / 1e3) + ' KB' : Math.round(n) + ' B';

// A choice the player has just made shows at once, then gives way to the saved value once the main process echoes it back.
const optVals = new Map<string, any>(); const optSubs = new Set<() => void>();
const optEmit = () => optSubs.forEach((f) => f());
export function setOpt(key: string, v: any) { optVals.set(key, v); optEmit(); setTimeout(() => { if (optVals.get(key) === v) { optVals.delete(key); optEmit(); } }, 4000); }
export function useOpt<T>(key: string, server: T): T {
  const o = useSyncExternalStore((cb) => { optSubs.add(cb); return () => optSubs.delete(cb); }, () => optVals.get(key));
  const same = o !== undefined && JSON.stringify(o) === JSON.stringify(server);
  useEffect(() => { if (same) { optVals.delete(key); optEmit(); } }, [same, key]);
  return o !== undefined ? o : server;
}
