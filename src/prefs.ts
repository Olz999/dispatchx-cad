import { TZ } from './store';

export const UP_DEF = {
  landing: '/dashboard', rememberPage: false, lastPage: '', restoreSession: true, confirmPrompts: true,
  dateFormat: 'short', timeDisplay: 'seconds', tz: 'Europe/London',
  shortcuts: true, keyAnswer: 'a', keyOpen: 'o',
};
export const userPrefs = (g: any) => ({ ...UP_DEF, ...(g?.settings?.userPrefs || {}) });

export const DATE_FORMATS: [string, string][] = [['short', 'Sat 19 Dec'], ['numeric', '19/12/2026'], ['long', '19 December 2026'], ['iso', '2026-12-19']];
export function fmtDate(t: number, f: string) {
  const o = (opt: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-GB', { timeZone: TZ(), ...opt });
  if (f === 'numeric') return o({ day: '2-digit', month: '2-digit', year: 'numeric' });
  if (f === 'long') return o({ day: 'numeric', month: 'long', year: 'numeric' });
  if (f === 'iso') return o({ day: '2-digit', month: '2-digit', year: 'numeric' }).split('/').reverse().join('-');
  return o({ weekday: 'short', day: 'numeric', month: 'short' });
}
export const ZONES: [string, string][] = [['Europe/London', 'United Kingdom (London)'], ['Europe/Dublin', 'Ireland (Dublin)'], ['Europe/Paris', 'Central Europe (Paris)'], ['UTC', 'UTC'], ['America/New_York', 'US Eastern (New York)'], ['America/Los_Angeles', 'US Pacific (Los Angeles)'], ['Asia/Dubai', 'Gulf (Dubai)'], ['Asia/Kolkata', 'India (Kolkata)'], ['Australia/Sydney', 'Australia (Sydney)'], ['Pacific/Auckland', 'New Zealand (Auckland)']];
export const LANDING: [string, string][] = [['/dashboard', 'Dashboard'], ['/calls', 'Call Taking'], ['/stacks', 'Incident Stacks'], ['/resources', 'Resources'], ['/ssp', 'System Status Plan'], ['/hospitals', 'Hospitals'], ['/buildings', 'Buildings'], ['/map', 'Map']];
