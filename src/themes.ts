// Layout (spacing, shape, text size) and colour are chosen separately, so any layout works with any colour theme.
export type LayoutVars = { pad: number; rowPad: number; radius: number; fs: number; ctl: number; label: string; blurb: string; best: string };

export const LAYOUTS: Record<string, LayoutVars> = {
  comfortable: { label: 'Comfortable', pad: 14, rowPad: 8, radius: 10, fs: 14, ctl: 36, blurb: 'Rounded controls, roomy rows and generous padding.', best: 'Everyday use and touch screens' },
  standard: { label: 'Standard', pad: 12, rowPad: 6, radius: 6, fs: 14, ctl: 34, blurb: 'Balanced spacing, gently rounded corners and the default text size.', best: 'A balanced default' },
  compact: { label: 'Compact', pad: 8, rowPad: 4, radius: 2, fs: 13, ctl: 30, blurb: 'Square controls with tighter rows and padding.', best: 'Small screens or busy shifts' },
  dense: { label: 'Dense', pad: 5, rowPad: 2, radius: 0, fs: 12.5, ctl: 26, blurb: 'Minimal padding and narrow rows. Text and buttons stay legible and usable.', best: 'Very large incident queues' },
  accessible: { label: 'Accessible', pad: 16, rowPad: 12, radius: 8, fs: 17, ctl: 44, blurb: 'Larger text, generous click targets and strong keyboard focus outlines.', best: 'Low vision, tremor or keyboard use' },
  custom: { label: 'Custom', pad: 12, rowPad: 6, radius: 6, fs: 14, ctl: 34, blurb: 'Set row height, text size, padding and corner radius yourself.', best: 'Fine tuning' },
};
export const LAYOUT_ORDER = ['comfortable', 'standard', 'compact', 'dense', 'accessible', 'custom'];

export type Palette = { label: string; blurb: string; dark: boolean; contrast?: boolean; bg: string; panel: string; panel2: string; line: string; text: string; muted: string; accent: string };
export const COLOURS: Record<string, Palette> = {
  'dispatch-dark': { label: 'Dispatch Dark', blurb: 'Charcoal backgrounds, slate panels and restrained blue accents.', dark: true, bg: '#14171c', panel: '#1d2128', panel2: '#252a33', line: '#343b47', text: '#e5e9f0', muted: '#9aa4b2', accent: '#4f8cff' },
  'control-room': { label: 'Control Room', blurb: 'Deep navy surfaces, muted teal accents and clear status indicators.', dark: true, bg: '#0a1628', panel: '#0f2038', panel2: '#14294a', line: '#213a5e', text: '#e3edf7', muted: '#8fa6bf', accent: '#2dd4bf' },
  daylight: { label: 'Daylight', blurb: 'Off-white panels, dark text and subtle borders.', dark: false, bg: '#f8fafc', panel: '#ffffff', panel2: '#f1f3f7', line: '#e2e8f0', text: '#0f172a', muted: '#64748b', accent: '#7c3aed' },
  'night-shift': { label: 'Night Shift', blurb: 'Low-brightness dark surfaces with subdued accents.', dark: true, bg: '#07080a', panel: '#0f1113', panel2: '#15181b', line: '#23282d', text: '#b4bcc6', muted: '#6f7882', accent: '#5b7a9d' },
  'high-contrast': { label: 'High Contrast', blurb: 'Black surfaces, white text and borders, and a bright yellow accent.', dark: true, contrast: true, bg: '#000000', panel: '#000000', panel2: '#161616', line: '#ffffff', text: '#ffffff', muted: '#d6d6d6', accent: '#ffd60a' },
  slate: { label: 'Slate', blurb: 'Neutral grey surfaces with restrained colour accents.', dark: true, bg: '#2a2d32', panel: '#353a41', panel2: '#3e444c', line: '#4d545e', text: '#eceff3', muted: '#a9b1bb', accent: '#7aa2c8' },
  midnight: { label: 'Midnight', blurb: 'Near-black surfaces with cool blue highlights.', dark: true, bg: '#05060d', panel: '#0b0d1a', panel2: '#11142a', line: '#1e2342', text: '#e8ecff', muted: '#8a93c0', accent: '#5b9dff' },
};
export const COLOUR_ORDER = ['dispatch-dark', 'control-room', 'daylight', 'night-shift', 'high-contrast', 'slate', 'midnight'];
export const SYSTEM_PAIR = { light: 'daylight', dark: 'dispatch-dark' };

export const DEFAULT_CUSTOM = { rowPad: 6, fs: 14, pad: 12, radius: 6 };

/** Work out what the saved settings mean. Older saves only had theme (light/dark/system) and density. */
export function resolveSettings(s: any, sysDark: boolean) {
  const layoutId = LAYOUTS[s.layout] ? s.layout : s.density === 'compact' ? 'compact' : 'comfortable';
  const colourId: string = s.colour || (s.theme === 'dark' ? 'dispatch-dark' : s.theme === 'light' ? 'daylight' : s.theme === 'system' || !s.theme ? 'system' : 'dispatch-dark');
  const palId = colourId === 'system' ? (sysDark ? SYSTEM_PAIR.dark : SYSTEM_PAIR.light) : COLOURS[colourId] ? colourId : 'dispatch-dark';
  const pal = COLOURS[palId];
  const base = LAYOUTS[layoutId];
  const c = { ...DEFAULT_CUSTOM, ...(s.layoutCustom || {}) };
  const lay = layoutId === 'custom' ? { ...base, pad: c.pad, rowPad: c.rowPad, radius: c.radius, fs: c.fs } : base;
  const fs = s.fontSize ? Number(s.fontSize) : lay.fs;
  const accent = typeof s.accent === 'string' && /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : pal.accent;
  return { layoutId, colourId, palId, pal, lay: { ...lay, fs }, accent };
}

export const onAccent = (hex: string) => {
  const n = parseInt(hex.slice(1), 16); const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0b1020' : '#ffffff';
};

/** Call categories. Cat 1 purple, Cat 2 red, Cat 3 orange, Cat 4 dark green, Urgent Non-Emergency (from healthcare professionals) light green, Cat 5 black.
 *  Inside the game they are numbered 1 to 6 so they sort in priority order: 5 is Urgent and 6 is Category 5 (a community pathway, no ambulance). */
export const URG_COLOUR = '#4ade80';
export const CAT5_COLOUR = '#000000';
export const CAT_COLOURS = ['', '#7c3aed', '#dc2626', '#ea580c', '#166534', URG_COLOUR, CAT5_COLOUR];
export const CAT_NAME = ['', 'Category 1', 'Category 2', 'Category 3', 'Category 4', 'Urgent Non-Emergency', 'Category 5'];
export const CAT_SHORT = ['', 'CAT 1', 'CAT 2', 'CAT 3', 'CAT 4', 'URG', 'CAT 5'];
// Fire grades share the same lookups, numbered 11 to 13 so they never clash with ambulance categories.
CAT_COLOURS[11] = '#dc2626'; CAT_COLOURS[12] = '#ea580c'; CAT_COLOURS[13] = '#6b7280';
CAT_NAME[11] = 'Emergency'; CAT_NAME[12] = 'Prompt'; CAT_NAME[13] = 'Non-Emergency';
CAT_SHORT[11] = 'EMERG'; CAT_SHORT[12] = 'PROMPT'; CAT_SHORT[13] = 'NON-EMERG';
// Police grades are numbered 21 to 25: Emergency, Priority, Response24, Scheduled Appointment and Contact Resolution.
CAT_COLOURS[21] = '#dc2626'; CAT_COLOURS[22] = '#1d4ed8'; CAT_COLOURS[23] = '#ea580c'; CAT_COLOURS[24] = '#6b7280'; CAT_COLOURS[25] = '#000000';
CAT_NAME[21] = 'Emergency'; CAT_NAME[22] = 'Priority'; CAT_NAME[23] = 'Response24'; CAT_NAME[24] = 'Scheduled Appointment'; CAT_NAME[25] = 'Contact Resolution';
CAT_SHORT[21] = 'EMERG'; CAT_SHORT[22] = 'PRIORITY'; CAT_SHORT[23] = 'R24'; CAT_SHORT[24] = 'APPT'; CAT_SHORT[25] = 'CR';
export const catName = (n: number) => CAT_NAME[n] || `Category ${n}`;
export const catShort = (n: number) => CAT_SHORT[n] || `CAT ${n}`;
