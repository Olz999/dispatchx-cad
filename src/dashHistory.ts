// Keeps a rolling record of the control-room numbers, so the Dashboard can draw live trends.
// It samples in the background for as long as the app is open, not only while the Dashboard is on screen.
import { getState, simNow } from './store';

export type Sample = { t: number; open: number; waiting: number; avail: number; busy: number; ringing: number };
const buf: Sample[] = [];
const MAX = 200;                // about 10 minutes at one sample every 3 seconds

export function sample() {
  const g: any = getState(); if (!g || !g.resources) return;
  const open = g.incidents.filter((i: any) => i.status !== 'CLEARED');
  const free = g.resources.filter((r: any) => (r.service || 'ambulance') === 'ambulance').filter((r: any) => ['AVAILABLE', 'CLEAR', 'AT POST', 'TO POST'].includes(r.status)).length;
  const busy = g.resources.filter((r: any) => (r.service || 'ambulance') === 'ambulance').filter((r: any) => ['ALLOCATED', 'MOBILE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL', 'HANDOVER'].includes(r.status)).length;
  buf.push({ t: simNow(g), open: open.length, waiting: open.filter((i: any) => i.status === 'UNALLOCATED' && !i.pending).length, avail: free, busy, ringing: g.calls.queue.filter((c: any) => c.state === 'ringing').length });
  if (buf.length > MAX) buf.shift();
}
if (typeof window !== 'undefined') { setInterval(sample, 3000); setTimeout(sample, 500); }
export const history = () => buf;
