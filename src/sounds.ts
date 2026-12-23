import EVENTS_JSON from './shared/notif-events.json';
// Alert sounds are made on the fly with the browser's audio engine, so there are no sound files to ship.
let ctx: AudioContext | null = null;
const ac = () => (ctx ||= new (window.AudioContext || (window as any).webkitAudioContext)());

type Note = [freq: number, start: number, dur: number, type?: OscillatorType, gain?: number];
export const SOUNDS: Record<string, { label: string; notes: Note[]; rank: number; blurb: string }> = {
  emergency: { label: 'Emergency', rank: 7, blurb: 'Three sharp alternating tones', notes: [[1100, 0, 0.11, 'square', 0.5], [800, 0.14, 0.11, 'square', 0.5], [1100, 0.28, 0.11, 'square', 0.5]] },
  critical:  { label: 'Critical',  rank: 6, blurb: 'Two strong rising tones', notes: [[660, 0, 0.2, 'sawtooth', 0.55], [990, 0.24, 0.3, 'sawtooth', 0.55]] },
  priority:  { label: 'Priority',  rank: 5, blurb: 'Two clear medium-high notes', notes: [[880, 0, 0.14, 'sine'], [1047, 0.17, 0.22, 'sine']] },
  request:   { label: 'Request',   rank: 4, blurb: 'Two short mid-pitched notes', notes: [[587, 0, 0.09, 'triangle'], [659, 0.14, 0.11, 'triangle']] },
  change:    { label: 'Change',    rank: 3, blurb: 'A descending two-note chime', notes: [[988, 0, 0.14, 'sine'], [740, 0.17, 0.3, 'sine']] },
  confirm:   { label: 'Confirm',   rank: 2, blurb: 'One clean mid-pitched ping', notes: [[784, 0, 0.2, 'sine']] },
  soft:      { label: 'Soft',      rank: 1, blurb: 'One quiet low tick', notes: [[300, 0, 0.05, 'triangle', 0.45]] },
  none:      { label: 'Silent',    rank: 0, blurb: 'No audio, visual only', notes: [] },
};
// Only the most important sound plays when several alerts arrive together, and tones never overlap.
let lastAt = 0, lastRank = 0;
export function playAlert(name: string, volume: number) {
  const d = SOUNDS[name]; if (!d || !d.notes.length) return;
  const now = Date.now();
  if (now - lastAt < 900 && d.rank <= lastRank) return;
  lastAt = now; lastRank = d.rank; play(name, volume);
}

export function play(name: string, volume = 0.6) {
  const def = SOUNDS[name];
  if (!def || !def.notes.length) return;
  try {
    const c = ac(); if (c.state === 'suspended') c.resume();
    const t0 = c.currentTime + 0.02;
    for (const [f, st, d, type = 'sine', gn = 0.7] of def.notes) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = f;
      const v = Math.max(0.0001, volume * gn * 0.35);
      g.gain.setValueAtTime(0.0001, t0 + st);
      g.gain.exponentialRampToValueAtTime(v, t0 + st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + st + d);
      o.connect(g).connect(c.destination); o.start(t0 + st); o.stop(t0 + st + d + 0.05);
    }
  } catch { /* no audio device: stay silent */ }
}

export const EVENTS: { key: string; label: string; hint: string; mode: string; sound: string; ack?: boolean }[] = EVENTS_JSON as any;
export const NOTIFICATION_DEFAULTS = {
  bannerSeconds: 10, toastSeconds: 6,
  sounds: { enabled: true, volume: 0.7, bannerVolume: 1, toastVolume: 0.6, emergencyVolume: 1, muteToasts: false, repeatCritical: false, crew: 'emergency', crewOn: true },
  events: Object.fromEntries(EVENTS.map((e) => [e.key, { mode: e.mode, sound: e.sound }])) as Record<string, { mode: string; sound: string }>,
};
export function notif(g: any) {
  const n = g.settings?.notifications || {};
  const events: Record<string, { mode: string; sound: string }> = { ...NOTIFICATION_DEFAULTS.events };
  for (const [k, v] of Object.entries(n.events || {})) { const o = { ...(events[k] || {}), ...(v as any) }; if (!SOUNDS[o.sound]) o.sound = NOTIFICATION_DEFAULTS.events[k]?.sound || 'soft'; events[k] = o; }
  const sounds = { ...NOTIFICATION_DEFAULTS.sounds, ...(n.sounds || {}) }; if (!SOUNDS[sounds.crew]) sounds.crew = 'emergency';
  return { ...NOTIFICATION_DEFAULTS, ...n, sounds, events };
}

// Only one window should make the noise when several screens are open. Each main window claims a heartbeat in
// localStorage; the oldest live claim plays.
const ME = Math.random().toString(36).slice(2);
export function isSoundLeader(): boolean {
  try {
    const now = Date.now();
    const raw = JSON.parse(localStorage.getItem('vc-sound-leader') || 'null');
    if (!raw || now - raw.t > 3000 || raw.id === ME) { localStorage.setItem('vc-sound-leader', JSON.stringify({ id: ME, t: now })); return true; }
    return false;
  } catch { return true; }
}
