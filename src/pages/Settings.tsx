import { useEffect, useState } from 'react';
import { act, fmtBytes, mmss } from '../store';
import { ACCENTS } from '../theme';
import { LAYOUTS, LAYOUT_ORDER, CAT_COLOURS, URG_COLOUR, CAT5_COLOUR, COLOURS, COLOUR_ORDER, SYSTEM_PAIR, resolveSettings } from '../themes';
import { SOUNDS, playAlert, notif, EVENTS } from '../sounds';
import { toast, STATUS_KEY, Modal, Icon, ask } from '../ui';
import { Card, Field, Select } from './sx';
import { TILE_SOURCES } from '../tiles';
import { Accessibility } from './SettingsExtra';
import { AppearanceReset, UserPrefsExtra, NotificationsExtra, Workspace, Account, Saves } from './SettingsUser';
import { CadRegion, CadViews, CallTakingExtra, DispatchPrefs, ResourcePrefs, BuildingsMgmt, MapExtra } from './SettingsCad';
import { SspSettings, Catalogue, Statuses } from './SettingsSys';
import { SysInfo, Roadmap, Changelog, About, Updates } from './SettingsInfo';

const HUB = [
  { group: 'My Settings', items: [
    { id: 'appearance', icon: 'star', tone: 'purple', title: 'Appearance', desc: 'Layout, colours, text size, motion and accessibility.' },
    { id: 'user', icon: 'user', tone: 'blue', title: 'Preferences', desc: 'Screens, landing page, clock, confirmations and workspaces.' },
    { id: 'notifications', icon: 'bell', tone: 'amber', title: 'Notifications', desc: 'Banners, toasts and alert sounds.' },
    { id: 'account', icon: 'coins', tone: 'green', title: 'Account & Saves', desc: 'Your profile and sign-in, plus saving, loading and new games.' } ] },
  { group: 'CAD Settings', items: [
    { id: 'cad', icon: 'settings', tone: 'indigo', title: 'CAD Preferences', desc: 'Crew behaviour, timings, shared sessions and default views.' },
    { id: 'calltaking', icon: 'phone', tone: 'red', title: 'Call Taking', desc: 'Auto call taking, call volume, shortcuts and ringing calls.' },
    { id: 'dispatch', icon: 'truck', tone: 'blue', title: 'Dispatch', desc: 'Assigning vehicles, filters, transport and C1 auto allocation.' },
    { id: 'resources', icon: 'car', tone: 'green', title: 'Resources', desc: 'Vehicle types, callsigns, list display and what each status means.' },
    { id: 'buildings', icon: 'building', tone: 'orange', title: 'Buildings', desc: 'Your buildings, hospitals and the building icon library.' },
    { id: 'maps', icon: 'map', tone: 'sky', title: 'Map & Region', desc: 'Region, default view, layers and markers.' },
    { id: 'ssp', icon: 'shield', tone: 'teal', title: 'System Status Plan', desc: 'Standby posts, demand levels and cover plans.' },
    { id: 'catalogue', icon: 'list', tone: 'purple', title: 'Nature of Call Catalogue', desc: 'Create, edit, import and export natures of call.' } ] },
  { group: 'About', items: [
    { id: 'sysinfo', icon: 'info', tone: 'blue', title: 'About & Updates', desc: 'Version and system information, changelog, roadmap and credits.' } ] },
];
// Pages that were merged into others still open from old links.
const ALIAS: Record<string, [string, string]> = { accessibility: ['appearance', 'Accessibility'], workspace: ['user', 'Workspaces'], saves: ['account', 'Saves'], statuses: ['resources', 'Status guide'], roadmap: ['sysinfo', 'Roadmap'], updates: ['sysinfo', 'Updates'], changelog: ['sysinfo', 'Changelog'], about: ['sysinfo', 'Credits'] };

/** Sections of one settings page, shown one at a time so a page is never a long scroll of everything. */
function Tabs({ tabs, first }: { tabs: [string, any][]; first?: string }) {
  const [t, setT] = useState(first && tabs.some(([n]) => n === first) ? first : tabs[0][0]);
  useEffect(() => { if (first && tabs.some(([n]) => n === first)) setT(first); }, [first]);
  const cur = tabs.find(([n]) => n === t) || tabs[0];
  return (<><div className="seg" style={{ marginBottom: 14 }}>{tabs.map(([n]) => <button key={n} className={n === cur[0] ? 'on' : ''} onClick={() => setT(n)}>{n}</button>)}</div>{cur[1]}</>);
}

const set = (patch: any) => act({ type: 'SETTINGS_SET', patch });
const Seg = ({ value, options, onChange }: any) => (
  <div className="seg">{options.map(([v, l]: any) => <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
);

const Desc = ({ children }: any) => <p className="sdesc">{children}</p>;

/** A tiny picture of the CAD in one layout and colour theme: top bar, a few incident rows and a button row. */
function MiniUI({ pal, accent, lay, w = 220 }: { pal: any; accent: string; lay?: { rowPad: number; radius: number; fs: number }; w?: number }) {
  const rp = lay ? Math.max(0.5, lay.rowPad / 2.4) : 3.5, rr = lay ? Math.min(6, lay.radius / 2.2) : 3, fs = lay ? Math.max(6, Math.min(10, lay.fs / 2)) : 7;
  const onA = (() => { const n = parseInt(accent.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) > 150 ? '#0b1020' : '#fff'; })();
  const row = (c: string, label: string, t: string, fg = '#fff') => <div style={{ background: c, color: fg, outline: c === '#000000' ? '1px solid #555' : undefined, font: `700 ${fs}px system-ui`, padding: `${rp}px 5px`, borderRadius: rr, marginBottom: 2, display: 'flex', justifyContent: 'space-between' }}><span>{label}</span><span>{t}</span></div>;
  return (
    <div style={{ width: w, maxWidth: '100%', background: pal.bg, border: `1px solid ${pal.line}`, borderRadius: rr * 2 + 2, overflow: 'hidden', font: `600 ${fs}px system-ui`, color: pal.text, whiteSpace: 'nowrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: pal.panel, borderBottom: `1px solid ${pal.line}`, padding: '4px 6px' }}>
        <b style={{ background: accent, color: onA, borderRadius: rr, padding: '1px 4px' }}>V</b>
        <span style={{ background: accent, color: onA, borderRadius: rr, padding: '1px 5px' }}>Calls</span><span style={{ color: pal.muted }}>Call Stacks</span><span style={{ color: pal.muted }}>Map</span>
        <span style={{ flex: 1 }} /><span style={{ background: '#334155', color: '#fff', borderRadius: rr, padding: '1px 5px' }}>NEW CALL</span><span style={{ fontFamily: 'monospace' }}>14:32</span>
      </div>
      <div style={{ padding: 6 }}>
        <div style={{ background: pal.panel, border: `1px solid ${pal.line}`, borderRadius: rr, padding: 4 }}>
          {row(CAT_COLOURS[1], 'CAT 1 · Cardiac arrest', '00:01')}{row(CAT_COLOURS[2], 'CAT 2 · Chest pain', '00:04')}{row(CAT_COLOURS[3], 'CAT 3 · Fall', '00:12')}{row(CAT_COLOURS[4], 'CAT 4 · Minor injury', '00:30')}{row(URG_COLOUR, 'URG · Urgent non-emergency', '01:10', '#052e16')}{row(CAT5_COLOUR, 'CAT 5 · Advice only', '02:00')}
          <div style={{ display: 'flex', gap: 4, marginTop: 4 }}><span style={{ background: accent, color: onA, borderRadius: rr, padding: '1px 6px' }}>Allocate</span><span style={{ border: `1px solid ${pal.line}`, borderRadius: rr, padding: '1px 6px', color: pal.muted }}>Cancel</span></div>
        </div>
      </div>
    </div>
  );
}

function ChoiceCard({ on, onClick, title, tag, children, preview, onHover }: any) {
  return (
    <button className={'choice' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on} onMouseEnter={() => onHover?.(true)} onMouseLeave={() => onHover?.(false)} onFocus={() => onHover?.(true)} onBlur={() => onHover?.(false)}>
      <div className="choice-prev">{preview}</div>
      <div className="choice-title"><b>{title}</b>{on && <span className="choice-tag">Current</span>}{tag && !on && <span className="choice-tag soft">{tag}</span>}</div>
      <div className="choice-body">{children}</div>
    </button>
  );
}

function AppearanceBody({ g }: any) {
  const s = g.settings;
  const sysDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const cur = resolveSettings(s, sysDark);
  const custom = { rowPad: 6, fs: 14, pad: 12, radius: 6, ...(s.layoutCustom || {}) };
  const useCustom = () => set({ layout: 'custom', layoutCustom: { rowPad: cur.lay.rowPad, fs: cur.lay.fs, pad: cur.lay.pad, radius: cur.lay.radius } });
  const slide = (k: string, label: string, hint: string, min: number, max: number, step = 1) => (
    <div className="formrow"><span><b>{label}: {custom[k]}px</b><span className="sub" style={{ display: 'block', margin: 0 }}>{hint}</span></span>
      <input type="range" min={min} max={max} step={step} value={custom[k]} aria-label={label} onChange={(e) => set({ layout: 'custom', layoutCustom: { [k]: Number(e.target.value) } })} /></div>);
  return (<>
    <div className="card"><h2>Layout</h2>
      <Desc>Spacing, row height, text size and how rounded the controls are. It never changes colours. Your saved column widths are kept whichever layout you pick. Click a card to apply it.</Desc>
      <div className="choices six">
        {LAYOUT_ORDER.map((id) => { const L = LAYOUTS[id]; const l = id === 'custom' ? { ...L, ...custom } : L; return (
          <ChoiceCard key={id} on={cur.layoutId === id} onClick={() => (id === 'custom' ? useCustom() : set({ layout: id }))} title={L.label}
            preview={<MiniUI pal={cur.pal} accent={cur.accent} lay={l} w={200} />}>
            <p>{L.blurb}</p><ul><li>Best for: {L.best}</li><li>Rows {l.rowPad * 2 + 18}px high · text {l.fs}px · corners {l.radius}px</li></ul>
          </ChoiceCard>); })}
      </div>
      {cur.layoutId === 'custom' && <div style={{ marginTop: 14 }}>
        <h3 style={{ margin: '0 0 4px' }}>Custom layout</h3>
        {slide('rowPad', 'Row height padding', 'Space above and below the text in table rows.', 0, 16)}
        {slide('fs', 'Text size', 'Base text size for the whole CAD.', 11, 20)}
        {slide('pad', 'Padding', 'Space inside cards and panels.', 2, 28)}
        {slide('radius', 'Corner radius', '0 is square, higher is rounder.', 0, 18)}
        <p className="sdesc">Reset to a preset: {['comfortable', 'standard', 'compact', 'dense', 'accessible'].map((id) => <button key={id} className="vlink" onClick={() => set({ layout: id })}>{LAYOUTS[id].label}</button>)}</p>
      </div>}
    </div>

    <div className="card"><h2>Colour theme</h2>
      <Desc>The colours of every window. Category colours (Cat 1 purple, Cat 2 red, Cat 3 orange, Cat 4 dark green, Urgent light green, Cat 5 black) stay the same in every theme, and always come with text labels.</Desc>
      <div className="choices">
        {COLOUR_ORDER.map((id) => { const P = COLOURS[id]; return (
          <ChoiceCard key={id} on={s.colour === id || (!s.colour && cur.colourId === id)} onClick={() => set({ colour: id })} title={P.label} tag={id === 'dispatch-dark' ? 'Default' : id === 'high-contrast' ? 'Accessibility' : ''}
            preview={<MiniUI pal={P} accent={s.accent && /^#/.test(s.accent) ? s.accent : P.accent} lay={cur.lay} w={200} />}>
            <p>{P.blurb}</p>
          </ChoiceCard>); })}
        <ChoiceCard on={cur.colourId === 'system' || s.colour === 'system'} onClick={() => set({ colour: 'system' })} title="System Default" tag={`Now ${sysDark ? 'dark' : 'light'}`}
          preview={<div style={{ position: 'relative', width: 200 }}><MiniUI pal={COLOURS[SYSTEM_PAIR.light]} accent={COLOURS[SYSTEM_PAIR.light].accent} lay={cur.lay} w={200} /><div style={{ position: 'absolute', inset: 0, clipPath: 'polygon(55% 0,100% 0,100% 100%,35% 100%)' }}><MiniUI pal={COLOURS[SYSTEM_PAIR.dark]} accent={COLOURS[SYSTEM_PAIR.dark].accent} lay={cur.lay} w={200} /></div></div>}>
          <p>Follows your computer's light or dark setting. Uses Daylight in light mode and Dispatch Dark in dark mode.</p>
        </ChoiceCard>
      </div></div>

    <div className="card"><h2>Text size</h2>
      <Desc>Change the text size without changing the layout. Leave it on the layout's own size unless you need larger or smaller text.</Desc>
      <div className="formrow"><span><b>{s.fontSize ? `${s.fontSize}px` : `Layout default (${cur.lay.fs}px)`}</b></span>
        <input type="range" min={11} max={22} step={0.5} value={s.fontSize || cur.lay.fs} aria-label="Text size" onChange={(e) => set({ fontSize: Number(e.target.value) })} />
        <button className="btn" disabled={!s.fontSize} onClick={() => set({ fontSize: null })}>Use layout default</button></div>
    </div>

    <div className="card"><h2>Accent colour</h2>
      <Desc>The highlight colour for the logo, active tab, primary buttons and selected items. It doesn't change category or status colours. "Theme default" uses the accent that comes with the colour theme.</Desc>
      <div className="swatches"><button className={!s.accent ? 'vchip on' : 'vchip'} onClick={() => set({ accent: null, accentChosen: false })}>Theme default</button>
        {ACCENTS.map((a) => <button key={a} aria-label={a} className={s.accent === a ? 'sw on' : 'sw'} style={{ background: a }} onClick={() => set({ accent: a, accentChosen: true })} />)}
        <label className="custom">Custom <input type="color" value={s.accent || cur.pal.accent} onChange={(e) => set({ accent: e.target.value, accentChosen: true })} /></label></div></div>

    <div className="card"><h2>Map display</h2>
      <Toggle label="Darken map tiles with dark colour themes" hint="Turns the bright street map dark so it doesn't glare. Has no effect in Daylight." on={s.mapDarkTiles} onChange={(v: boolean) => set({ mapDarkTiles: v })} /></div>
  </>);
}

function Monitor({ label, children, w = 150, h = 92 }: any) {
  return (<div className="mon" style={{ width: w }}><div className="mon-scr" style={{ height: h }}><div className="mon-bar"><i /><i /><i /><b>{label}</b></div>{children}</div><div className="mon-stand" /></div>);
}
const Lines = ({ n = 4 }: { n?: number }) => <div className="mon-lines">{Array.from({ length: n }).map((_, i) => <span key={i} style={{ width: `${95 - ((i * 13) % 40)}%`, background: ['#7c3aed', '#dc2626', '#ea580c', '#ca8a04'][i % 4] }} />)}</div>;

function UserPrefsBody({ g }: any) {
  const s = g.settings;
  return (<>
    <div className="card"><h2>Screen setup</h2>
      <Desc>Choose how many monitors you play on. You can change this at any time. Incident pop-up windows work in both set-ups.</Desc>
      <div className="choices two">
        <ChoiceCard on={s.screenSetup === 'single'} onClick={() => set({ screenSetup: 'single' })} title="Single screen"
          preview={<Monitor label="DispatchX CAD" w={190} h={110}><div className="mon-tabs"><em className="on">Calls</em><em>Call Stacks</em><em>Resources</em><em>Map</em></div><Lines n={5} /></Monitor>}>
          <p>Everything in one window. You move between pages with the tabs in the top bar.</p>
          <ul><li>Best for a laptop or one monitor</li><li>No extra windows to manage</li><li>Incidents still open in their own pop-up when you click them</li></ul>
        </ChoiceCard>
        <ChoiceCard on={s.screenSetup === 'multi'} onClick={() => set({ screenSetup: 'multi' })} title="Multiple screens"
          preview={<div className="mon-row"><Monitor label="Calls" w={92} h={64}><Lines n={3} /></Monitor><Monitor label="Call Stacks" w={92} h={64}><Lines n={4} /></Monitor><Monitor label="Map" w={92} h={64}><div className="mon-map" /></Monitor></div>}>
          <p>A Screens button appears in the top bar. Use it to open Calls, Call Stacks, Resources or the Map in their own windows and drag them onto other monitors.</p>
          <ul><li>Best for a dispatch desk with two or more monitors</li><li>All windows stay in sync in real time</li><li>Only one window plays the alert sounds, so nothing doubles up</li></ul>
        </ChoiceCard>
      </div></div>
  </>);
}

function CadPrefsBody({ g }: any) {
  const r = g.rules;
  return (<>
    <div className="card"><h2>Scene and hospital times</h2>
      <p className="sub">Scales how long crews spend on scene and handing over at hospital. Lower is quicker turnaround.</p>
      <Desc>1.00× is the standard length. 0.50× halves the time crews spend on scene and at hospital, so vehicles come back sooner. 2.00× doubles it, which keeps your fleet busy for longer.</Desc>
      <label>Time scale: <b>{r.timeScale.toFixed(2)}×</b>
        <input type="range" min={0.25} max={2} step={0.25} value={r.timeScale} onChange={(e) => act({ type: 'RULES_SET', patch: { timeScale: +e.target.value } })} /></label></div>
    <div className="card"><h2>Resource status rules</h2>
      <p className="sub">How crews behave between jobs.</p>
      <Desc>The delay between you allocating a vehicle and its crew going Mobile. Each allocation picks a random time between these two values.</Desc>
      <div className="num-row"><span>Turn-out time after allocation (seconds)</span>
        <input type="number" min={0} max={120} value={(r.mobileDelaySec || [5, 25])[0]} onChange={(e) => act({ type: 'RULES_SET', patch: { mobileDelaySec: [Math.max(0, +e.target.value), Math.max(+e.target.value, (r.mobileDelaySec || [5, 25])[1])] } })} />
        <span>to</span>
        <input type="number" min={0} max={120} value={(r.mobileDelaySec || [5, 25])[1]} onChange={(e) => act({ type: 'RULES_SET', patch: { mobileDelaySec: [Math.min((r.mobileDelaySec || [5, 25])[0], +e.target.value), Math.max(0, +e.target.value)] } })} /></div>
      <Desc>When on, crews at post take one 30 minute meal break by themselves, and become Available when it ends. When off, you start and end meal breaks yourself from the right-click status menu.</Desc>
      <label className="check"><input type="checkbox" checked={r.autoMealBreak !== false} onChange={(e) => act({ type: 'RULES_SET', patch: { autoMealBreak: e.target.checked } })} />Crews at post take their 30 minute meal break automatically, in a 2 hour window in the middle of their shift</label>
      <Desc>When on, a vehicle that has been Clear for a while drives back to the nearest station by itself instead of waiting for you to send it.</Desc>
      <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={!!r.autoReturn?.enabled} onChange={(e) => act({ type: 'RULES_SET', patch: { autoReturn: { ...(r.autoReturn || { minutes: 10 }), enabled: e.target.checked } } })} />Send idle Clear vehicles to the nearest post</label>
      {r.autoReturn?.enabled && <div className="num-row"><span>After being clear for</span><input type="number" min={1} max={120} value={r.autoReturn.minutes} onChange={(e) => act({ type: 'RULES_SET', patch: { autoReturn: { ...r.autoReturn, minutes: Math.max(1, +e.target.value) } } })} /><span>minutes</span></div>}
    </div>
    <div className="card"><h2>System events</h2>
      <Desc>Now and then the dispatch system drops out for under a minute. You can't allocate vehicles while it's down, and you're told when it comes back. Turn off if you don't want these interruptions.</Desc>
      <label className="check"><input type="checkbox" checked={r.outages !== false} onChange={(e) => act({ type: 'RULES_SET', patch: { outages: e.target.checked } })} />Occasional short dispatch system disruptions (allocation is unavailable for under a minute)</label></div>
    <div className="card"><h2>Response targets</h2>
      <p className="sub">Set by the system and cannot be changed. Time from incident creation to the first vehicle arriving. Meeting a target earns credits.</p>
      {[1, 2, 3, 4].map((c) => <div className="formrow" key={c}><span><b>Category {c}</b></span><span className="mono">{r.targets[c] >= 3600 ? `${r.targets[c] / 3600} hours` : `${Math.round(r.targets[c] / 60)} minutes`}</span></div>)}</div>
  </>);
}

function CallTakingBody({ g }: any) {
  const c = g.calls; const patch = (p: any) => act({ type: 'CALL_CONFIG_SET', patch: p });
  const cov = g.rules.coverage || { enabled: true, maxMinutes: 20, maxKm: 15, areaKm: 6, trusts: [] };
  const setCov = (p: any) => act({ type: 'RULES_SET', patch: { coverage: { ...cov, ...p } } });
  const [trusts, setTrusts] = useState<any[]>([]);
  useEffect(() => { window.api.trustList().then(setTrusts); }, []);
  const home = trusts.find((t) => t.id === g.region.trust);
  return (<>
    <div className="card"><h2>Service area</h2>
      <p className="sub">Stops calls appearing somewhere your ambulances could not realistically cover, such as another ambulance trust's area across a river.</p>
      <Desc>On: calls only come from places your stations can realistically reach. Off: calls can appear anywhere in the region, even where no ambulance could get to them quickly.</Desc>
      <label className="check"><input type="checkbox" checked={cov.enabled} onChange={(e) => setCov({ enabled: e.target.checked })} /> Only generate calls inside my service area</label>
      {cov.enabled && (<>
        <p className="sub" style={{ marginTop: 10 }}>Your home trust: <b>{home ? home.name : 'not detected yet (needs the online address service)'}</b></p>
        <Desc>The two limits below are both applied: a call has to be close enough by road time and by straight-line distance.</Desc>
        <label className="num-row">Calls must be within
          <input type="number" min={3} max={60} value={cov.maxMinutes} onChange={(e) => setCov({ maxMinutes: Math.max(3, +e.target.value) })} /> minutes' blue-light drive of one of my stations</label>
        <label className="num-row">and within
          <input type="number" min={2} max={100} value={cov.maxKm} onChange={(e) => setCov({ maxKm: Math.max(2, +e.target.value) })} /> km in a straight line</label>
        <Desc>Calls are spread around each of your stations. Build a new station and calls start appearing around it. This sets how far around each station they appear.</Desc>
        <label className="num-row">Calls appear up to
          <input type="number" min={2} max={25} value={cov.areaKm || 6} onChange={(e) => setCov({ areaKm: Math.min(25, Math.max(2, +e.target.value)) })} /> km around each of my stations</label>
        <p className="sub" style={{ marginTop: 10 }}>Also take calls from these other trusts' areas:</p>
        <Desc>Tick a neighbouring trust to receive calls from its area as well, as if you were providing mutual aid.</Desc>
        <div className="trustgrid">{trusts.filter((t) => t.id !== g.region.trust).map((t) => (
          <label className="check" key={t.id}><input type="checkbox" checked={(cov.trusts || []).includes(t.id)} onChange={(e) => setCov({ trusts: e.target.checked ? [...(cov.trusts || []), t.id] : (cov.trusts || []).filter((x: string) => x !== t.id) })} /> {t.name}</label>
        ))}</div>
      </>)}
    </div>
    <div className="card"><h2>Ringing calls</h2>
      <Desc>How long a 999 call can ring before the caller hangs up (counted as abandoned), and how many calls can ring at the same time.</Desc>
      <label className="num-row">Unanswered calls are abandoned after
        <input type="number" min={30} max={900} value={c.ringTimeoutSec} onChange={(e) => patch({ ringTimeoutSec: Math.max(30, +e.target.value) })} /> seconds</label>
      <label className="num-row">Most calls that can ring at once
        <input type="number" min={1} max={30} value={c.maxRinging} onChange={(e) => patch({ maxRinging: Math.max(1, +e.target.value) })} /></label></div>
  </>);
}

function MapRegionBody({ g }: any) {
  const [presets, setPresets] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { window.api.regionPresets().then(setPresets); }, []);
  const avail = g.mapData?.available || {}, dls = g.mapData?.downloads || {};
  const cur = g.region;

  const search = async (e: React.FormEvent) => {
    e.preventDefault(); if (!q.trim()) return; setBusy(true); setErr('');
    const r = await window.api.regionSearch(q); setBusy(false);
    if (r.ok) setResults(r.results); else { setErr(r.error); setResults(null); }
  };
  const play = (r: any) => { if (ask(`Start a new shift in ${r.name}? Your current incidents and fleet are replaced. Credits and settings are kept.`)) window.api.regionActivate(r); };

  const Row = ({ r }: { r: any }) => {
    const a = avail[r.id], d = dls[r.id]; const downloading = d?.status === 'downloading';
    const pct = downloading ? Math.min(100, Math.round((d.done / d.total) * 100)) : 0;
    return (
      <div className="line region-row">
        <div className="region-info"><b>{r.name}</b>
          <div className="muted">{a ? `${a.addresses.toLocaleString('en-GB')} addresses · ${a.hospitals} hospitals · offline data saved` : `${r.radiusKm} km around the centre · live map data`}</div>
          {downloading && (
            <div className="dl">
              <div className="bar active"><i style={{ width: `${Math.max(pct, 3)}%` }} /></div>
              <div className="dl-step"><b>{d.message}</b> <span className="muted">· {pct}% done</span></div>
              <div className="dl-stats mono">
                <span>{fmtBytes(d.bytes || 0)} downloaded</span>
                <span>{d.rate > 0 ? `${fmtBytes(d.rate)}/s` : 'waiting for data'}</span>
                <span>{mmss(d.elapsedSec || 0)} elapsed</span>
                <span>{d.requests || 0} requests</span>
              </div>
              {d.reused > 0 && <div className="muted">{fmtBytes(d.reused)} reused from an earlier attempt</div>}
              {d.note && <div className="dl-note">{d.note}</div>}
              {d.server && <div className="muted">Server: {d.server}</div>}
            </div>
          )}
          {d?.status === 'error' && <div className="late">Download stopped: {d.error}. Anything already downloaded is kept, so pressing Try again carries on from where it stopped.</div>}
          {d?.status === 'done' && d.message && d.message !== 'Done' && <div className="dl-note">{d.message}</div>}
          {d?.status === 'cancelled' && <div className="muted">{d.message}</div>}</div>
        <span className="spacer" />
        {cur.id === r.id && <span className="tag grey">Current region</span>}
        {downloading
          ? <button className="btn small" onClick={() => window.api.regionCancel(r.id)}>Cancel</button>
          : <button className="btn small" title="Optional: saves roads and addresses on this computer so the game works without the live services" onClick={() => window.api.regionDownload(r)}>{d?.status === 'error' || d?.status === 'cancelled' ? 'Try offline download again' : a ? 'Update offline data' : 'Download offline data'}</button>}
        {!downloading && cur.id !== r.id && <button className="btn primary small" onClick={() => play(r)}>Play here</button>}
      </div>
    );
  };

  const curAvail = avail[cur.id];
  const lv = g.mapData?.live;
  const [tests, setTests] = useState<any[] | null>(null);
  const [testing, setTesting] = useState(false);
  const [testErr, setTestErr] = useState('');
  const runTest = async () => { setTesting(true); setTestErr(''); setTests(null); const r = await window.api.liveTest(); setTesting(false); if (r.ok) setTests(r.results); else setTestErr(r.error); };
  return (<>
    <div className="card"><h2>Current region: {cur.name}</h2>
      {curAvail
        ? <p className="sub">Offline map data is saved on this computer ({curAvail.addresses.toLocaleString('en-GB')} addresses, {curAvail.hospitals} hospitals). It is only a back-up for routes if the live services are down. Call addresses always come from the live service.</p>
        : <p className="sub">Live map mode. There is nothing to download: real addresses, road routes and hospital locations are fetched in small requests while you play, then remembered on this computer.</p>}
      {lv && (
        <div className="dl-stats mono" style={{ margin: '6px 0' }}>
          <span>{lv.addresses} addresses collected</span>
          <span>buildings: {lv.buildings === 'ready' ? 'ready' : lv.buildings === 'failed' ? 'could not load' : 'loading'}</span>
          <span>{lv.routesOk} routes</span>
          {lv.routesFailed > 0 && <span>{lv.routesFailed} route problems</span>}
          {lv.lastRouteMs > 0 && <span>last route {(lv.lastRouteMs / 1000).toFixed(1)}s</span>}
        </div>)}
      {lv?.diag && <div className="sub mono" style={{ margin: '4px 0' }}>Address search: {lv.addresses} addresses across {lv.diag.areasCovered} of {lv.diag.areasTotal} areas · {lv.diag.exact} at a house · {lv.diag.road + lv.diag.building} beside a road · {lv.diag.none} nothing nearby · {lv.diag.outside} outside service area</div>}
      {!curAvail && lv?.lastError && <div className="dl-note">Last problem: {lv.lastError}</div>}
      <div className="row" style={{ marginTop: 8 }}><button className="btn" onClick={runTest} disabled={testing}>{testing ? 'Testing…' : 'Test connection'}</button><span className="sub">Checks each online service this game uses.</span></div>
      {testErr && <p className="late">{testErr}</p>}
      {tests && tests.map((t, i) => <div className="line" key={i}><span className={`status ${t.ok ? 'active' : 'ringing'}`}>{t.ok ? 'OK' : 'Failed'}</span><span><b>{t.name}</b> <span className="muted">· {(t.ms / 1000).toFixed(1)}s · {t.detail}</span></span></div>)}
    </div>
    <div className="card"><h2>Regions</h2>
      <p className="sub">Play here starts a new shift straight away. Offline data is optional.</p>
      {presets.map((r) => <Row key={r.id} r={r} />)}
    </div>
    <div className="card"><h2>Find another place in the UK</h2>
      <form className="row" onSubmit={search}><input className="search" style={{ marginBottom: 0 }} placeholder="Town, city or postcode…" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn primary" disabled={busy}>{busy ? 'Searching…' : 'Search'}</button></form>
      {err && <p className="late">{err}</p>}
      {results && results.length === 0 && <p className="sub">No places found.</p>}
      {results && results.map((r) => <Row key={r.id} r={r} />)}
    </div>
  </>);
}


const Toggle = ({ label, hint, on, onChange, disabled }: any) => (
  <label className="formrow"><span><b>{label}</b>{hint && <span className="sub" style={{ display: 'block', margin: 0 }}>{hint}</span>}</span>
    <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /></label>
);

function NotificationsBody({ g }: any) {
  const n = notif(g);
  const setN = (patch: any) => set({ notifications: patch });
  const setSound = (patch: any) => setN({ sounds: patch });
  const setEv = (k: string, patch: any) => setN({ events: { [k]: patch } });
  const test = (k: string, sound: string, toast: boolean) => { playAlert(sound, n.sounds.volume * (toast ? n.sounds.toastVolume : n.sounds.bannerVolume)); act({ type: 'NOTIF_TEST', kind: k }); };
  const row = (k: string, label: string, hint: string, fixed = false) => {
    const ev = fixed ? { mode: 'banner', sound: n.sounds.crew } : n.events[k];
    return (
      <div className="notif-row" key={k}>
        <div><b>{label}</b><div className="muted small">{hint}</div></div>
        <select value={ev.mode} disabled={fixed} onChange={(e) => setEv(k, { mode: e.target.value })} aria-label={label + ' shown as'}>
          <option value="banner">Banner</option><option value="toast">Toast</option><option value="off">Off</option>
        </select>
        <select value={ev.sound} onChange={(e) => (fixed ? setSound({ crew: e.target.value }) : setEv(k, { sound: e.target.value }))} aria-label={label + ' sound'}>
          {Object.entries(SOUNDS).map(([id, d]: any) => <option key={id} value={id}>{d.label}</option>)}
        </select>
        <button className="btn small" onClick={() => (fixed ? playAlert(n.sounds.crew, n.sounds.volume * n.sounds.bannerVolume) : test(k, ev.sound, ev.mode === 'toast'))}>Test</button>
      </div>
    );
  };
  const head = <div className="notif-row head"><span>Alert</span><span>Shown as</span><span>Sound</span><span /></div>;
  const vol = (label: string, k: string, d: string) => <div className="formrow"><span><b>{label}</b><span className="sub" style={{ display: 'block', margin: 0 }}>{d}</span></span><span><input type="range" min={0} max={1} step={0.05} value={n.sounds[k]} onChange={(e) => setSound({ [k]: +e.target.value })} /> {Math.round(n.sounds[k] * 100)}%</span></div>;
  return (<>
    <div className="card"><h2>How alerts reach you</h2>
      <p className="sub"><b>Banners</b> sit in the top bar for critical or pertinent alerts. Emergency ones stay until acknowledged. <b>Toasts</b> appear bottom right for routine updates, repeats are combined and they expire quickly. Alerts never show an address. Click one to open its incident, and use the bell in the top bar to review anything you dismissed.</p>
      <div className="formrow"><span><b>Banners disappear after</b><span className="sub" style={{ display: 'block', margin: 0 }}>How long a banner stays in the top bar. Emergency banners ignore this and stay until acknowledged.</span></span>
        <span><input type="number" min={3} max={60} value={n.bannerSeconds} style={{ width: 70 }} onChange={(e) => setN({ bannerSeconds: Math.max(3, Math.min(60, +e.target.value || 10)) })} /> seconds</span></div>
      <div className="formrow"><span><b>Toasts disappear after</b><span className="sub" style={{ display: 'block', margin: 0 }}>How long a toast stays bottom right before fading away.</span></span>
        <span><input type="number" min={2} max={30} value={n.toastSeconds} style={{ width: 70 }} onChange={(e) => setN({ toastSeconds: Math.max(2, Math.min(30, +e.target.value || 6)) })} /> seconds</span></div>
    </div>
    <div className="card"><h2>Banner alerts</h2>
      {head}
      {row('crew', 'Crew emergency', 'Urgent crew assistance activated. Always a banner, and stays until acknowledged.', true)}
      {EVENTS.filter((e) => e.mode === 'banner').map((e) => row(e.key, e.label, e.hint + (e.ack ? ' Stays until acknowledged or resolved.' : '')))}
    </div>
    <div className="card"><h2>Toast notifications</h2>
      {head}
      {EVENTS.filter((e) => e.mode === 'toast').map((e) => row(e.key, e.label, e.hint))}
    </div>
    <div className="card"><h2>Sounds</h2>
      <Toggle label="Play alert sounds" hint="Turn off for visual alerts only." on={n.sounds.enabled} onChange={(v: boolean) => setSound({ enabled: v })} />
      {vol('Master volume', 'volume', 'Overall loudness of every alert sound.')}{vol('Banner alert volume', 'bannerVolume', 'Loudness of banner alerts, on top of the master volume.')}{vol('Toast volume', 'toastVolume', 'Loudness of toast sounds, on top of the master volume.')}
      <Toggle label="Mute toast sounds" hint="Toasts stay visual only." on={!!n.sounds.muteToasts} onChange={(v: boolean) => setSound({ muteToasts: v })} />
      <Toggle label="Repeat Critical alerts until acknowledged" hint="Emergency alerts always repeat until acknowledged." on={!!n.sounds.repeatCritical} onChange={(v: boolean) => setSound({ repeatCritical: v })} />
      <p className="sub">When alerts arrive together only the most important sound plays. With several screens open, only one makes the noise. Every alert also has text and an icon, not just colour or sound.</p>
    </div>
  </>);
}


const Appearance = ({ g, tab }: any) => <Tabs first={tab} tabs={[['Appearance', <><AppearanceBody g={g} /><AppearanceReset /></>], ['Accessibility', <Accessibility g={g} />]]} />;
const UserPrefs = ({ g, tab }: any) => <Tabs first={tab} tabs={[['General', <><UserPrefsExtra g={g} /><UserPrefsBody g={g} /></>], ['Workspaces', <Workspace g={g} />]]} />;
const CadPrefs = ({ g }: any) => <><CadPrefsBody g={g} /><CadViews g={g} /></>;
const CallTaking = ({ g }: any) => <><CallTakingBody g={g} /><CallTakingExtra g={g} /></>;
function TileSource({ g }: any) {
  const t = { provider: 'osm', key: '', url: '', ...(g.settings.tileSource || {}) }, src = TILE_SOURCES[t.provider] || TILE_SOURCES.osm;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const put = (patch: any) => { setMsg(null); set({ tileSource: { ...t, ...patch } }); };
  return (
    <Card icon="map" title="Map pictures" sub="Where the map pictures come from. Every choice uses OpenStreetMap data. Players need an internet connection, and nothing has to be downloaded.">
      <Field label="Map source"><Select value={t.provider} onChange={(v: string) => put({ provider: v })} options={Object.entries(TILE_SOURCES).map(([id, x]: any) => [id, x.name])} /></Field>
      <p className="sub" style={{ margin: '0 0 8px' }}>{src.hint}</p>
      {src.key && <Field label="Key"><input className="search" style={{ marginBottom: 0 }} type="password" placeholder="Paste your key here" value={t.key} onChange={(e) => put({ key: e.target.value })} /></Field>}
      {t.provider === 'custom' && <Field label="Tile address"><input className="search" style={{ marginBottom: 0 }} placeholder="https://example.com/tiles/{z}/{x}/{y}.png" value={t.url} onChange={(e) => put({ url: e.target.value })} /></Field>}
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <button className="btn" disabled={busy} onClick={async () => { setBusy(true); const r = await window.api.tilesTest(t); setMsg({ ok: r.ok, text: r.ok ? 'This map source works.' : r.error || 'That did not work.' }); setBusy(false); }}>Test this source</button>
        {msg && <span className={msg.ok ? 'ok' : 'bad'}>{msg.text}</span>}
      </div>
      {t.provider === 'osm' && <p className="sub" style={{ margin: '8px 0 0' }}>The free OpenStreetMap server is for light use. Before the game is shared with other players, switch to a hosted source above.</p>}
    </Card>);
}
const MapRegion = ({ g }: any) => <><TileSource g={g} /><MapRegionBody g={g} /><MapExtra g={g} /></>;
const AccountSaves = ({ g, tab }: any) => <Tabs first={tab} tabs={[['Account', <Account g={g} />], ['Saves', <Saves g={g} />]]} />;
const Resources = ({ g, tab }: any) => <Tabs first={tab} tabs={[['Resources', <ResourcePrefs g={g} />], ['Status guide', <Statuses />]]} />;
const AboutUpdates = ({ g, tab }: any) => <Tabs first={tab} tabs={[['Updates', <Updates />], ['System', <SysInfo g={g} />], ['Changelog', <Changelog />], ['Roadmap', <Roadmap g={g} />], ['Credits', <About />]]} />;
const Notifications = ({ g }: any) => <><NotificationsBody g={g} /><NotificationsExtra g={g} /></>;

export default function Settings({ g, route }: { g: any; route: string }) {
  const rawSub = route.split('/')[2];
  const [sub, tab] = ALIAS[rawSub] || [rawSub, ''];
  const [find, setFind] = useState('');
  const all = HUB.flatMap((x) => x.items.map((i) => ({ ...i, group: x.group })));
  if (!sub) return (
    <div className="page wide">
      <div className="row between"><div><h1>Welcome back, {g.operator.name}</h1><p className="sub">Manage your DispatchX CAD preferences</p></div>
        <div className="searchbox"><Icon n="search" size={15} /><input placeholder="Search settings…" value={find} onChange={(e) => setFind(e.target.value)} /></div></div>
      {HUB.map((grp) => {
        const items = grp.items.filter((i) => (i.title + ' ' + i.desc).toLowerCase().includes(find.toLowerCase()));
        if (!items.length) return null;
        return (<section key={grp.group}><h3 className="grp">{grp.group}<span className="count">{items.length}</span></h3>
          <div className="hub">{items.map((i) => (<a className={`card hubcard t-${i.tone}`} key={i.id} href={`#/settings/${i.id}`}>
            <span className="hub-ic"><Icon n={i.icon} size={22} /></span><span className="hub-tx"><b>{i.title}</b><span>{i.desc}</span></span></a>))}</div></section>);
      })}
    </div>);
  const item = all.find((i) => i.id === sub);
  const body = sub === 'appearance' ? <Appearance g={g} tab={tab} /> : sub === 'user' ? <UserPrefs g={g} tab={tab} /> : sub === 'cad' ? <CadPrefs g={g} /> : sub === 'calltaking' ? <CallTaking g={g} /> :
    sub === 'notifications' ? <Notifications g={g} /> : sub === 'account' ? <AccountSaves g={g} tab={tab} /> : sub === 'dispatch' ? <DispatchPrefs g={g} /> : sub === 'resources' ? <Resources g={g} tab={tab} /> :
    sub === 'buildings' ? <BuildingsMgmt g={g} /> : sub === 'maps' ? <MapRegion g={g} /> : sub === 'sysinfo' ? <AboutUpdates g={g} tab={tab} /> : sub === 'ssp' ? <SspSettings g={g} /> : sub === 'catalogue' ? <Catalogue g={g} /> :
    <div className="card"><p className="empty">This settings page does not exist.</p></div>;
  return (<div className="page wide settings-page">
    <aside className="set-side">
      <a className="back" href="#/settings">← All settings</a>
      {HUB.map((grp) => <div key={grp.group}><div className="set-grp">{grp.group}</div>
        {grp.items.map((i) => <a key={i.id} href={`#/settings/${i.id}`} className={`set-link t-${i.tone} ${i.id === sub ? 'on' : ''}`}><span className="set-ic"><Icon n={i.icon} size={14} /></span>{i.title}</a>)}</div>)}
    </aside>
    <div className="set-main">
      {item && <div className={`set-head t-${item.tone}`}><span className="hub-ic"><Icon n={item.icon} size={24} /></span><div><h1>{item.title}</h1><p className="sub">{item.desc}</p></div></div>}
      {body}
    </div></div>);
}
