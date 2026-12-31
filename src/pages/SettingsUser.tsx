import { useEffect, useRef, useState } from 'react';
import { act } from '../store';
import { Icon, Modal, toast, ask } from '../ui';
import { Badge } from '../meta';
import { STACKS } from '../store';
import { userPrefs, DATE_FORMATS, ZONES, LANDING, fmtDate } from '../prefs';
import { useAccount, accounts } from '../accounts';
import { setGuest } from '../auth/Auth';
import { set, Toggle, Seg, Field, Card, Select, TextPrompt, Confirm, download, pickFile } from './sx';

const AP_RESET = { layout: 'comfortable', colour: 'dispatch-dark', accent: null, fontSize: null, layoutCustom: { rowPad: 6, fs: 14, pad: 12, radius: 6 } };
export function AppearanceReset() {
  const [open, setOpen] = useState(false);
  return (<>
    <Card icon="star" title="Reset appearance" sub="Puts the layout preset, colour theme, accent colour and font size back to their defaults. Your other settings are not touched.">
      <button className="btn" onClick={() => setOpen(true)}>Reset appearance to default…</button></Card>
    {open && <Confirm title="Reset appearance?" sub="Comfortable layout, Dispatch Dark colours" body="The accent colour, text size and any custom layout values return to their defaults." action="Reset appearance" onClose={() => setOpen(false)} onDone={() => { set(AP_RESET); setOpen(false); toast('ok', 'Appearance reset to default.'); }} />}
  </>);
}

export function UserPrefsExtra({ g }: any) {
  const u = userPrefs(g), s = g.settings;
  const up = (p: any) => set({ userPrefs: { ...(s.userPrefs || {}), ...p } });
  const [fs, setFs] = useState<{ fullscreen: boolean; startFullscreen: boolean }>({ fullscreen: false, startFullscreen: true });
  useEffect(() => { window.api.windowState?.().then((x: any) => x && typeof x.fullscreen === 'boolean' && setFs(x)).catch(() => {}); }, []);
  return (<>
    <Card icon="screens" title="Full screen" sub="The main window opens full screen. Press F11 at any time to switch.">
      <Toggle label="Open in full screen" hint="Start the game full screen, from the login page onwards." on={fs.startFullscreen} onChange={async (v: boolean) => { setFs({ ...fs, startFullscreen: v }); await window.api.setFullscreen?.(null, v); }} />
      <Field label="Right now"><button className="btn small" onClick={async () => { await window.api.setFullscreen?.(!fs.fullscreen); const st = await window.api.windowState?.(); if (st) setFs(st); }}>{fs.fullscreen ? 'Exit full screen' : 'Go full screen'}</button></Field>
    </Card>
    <Card icon="dashboard" title="Landing page and session" sub="Where DispatchX CAD opens and what it remembers between sessions.">
      <Field label="Default landing page" hint="The screen shown when you start the game."><Select value={u.landing} onChange={(v: string) => up({ landing: v })} options={LANDING} /></Field>
      <Toggle label="Remember last opened page" hint="Start on the page you were last using instead of the landing page." on={u.rememberPage} onChange={(v: boolean) => up({ rememberPage: v })} />
      <Toggle label="Restore previous session layout" hint="Keeps your column widths, stack choices and map layers from last time. Turn off to start every session from the default workspace." on={u.restoreSession} onChange={(v: boolean) => up({ restoreSession: v })} />
    </Card>
    <Card icon="clock" title="Clock, date and time display" sub="How times and dates are shown in the top bar and the stacks. The game always runs on real UK time.">
      <Field label="12-hour or 24-hour clock"><Seg value={s.timeFormat} onChange={(timeFormat: string) => set({ timeFormat })} options={[['24h', '24-hour'], ['12h', '12-hour']]} /></Field>
      <Field label="Date format" hint={`Example: ${fmtDate(Date.now(), u.dateFormat)}`}><Select value={u.dateFormat} onChange={(v: string) => up({ dateFormat: v })} options={DATE_FORMATS.map(([k]) => [k, fmtDate(Date.now(), k)])} /></Field>
      <Field label="Time display" hint="Show seconds on the top bar clock."><Seg value={u.timeDisplay} onChange={(v: string) => up({ timeDisplay: v })} options={[['seconds', 'With seconds'], ['minutes', 'Hours and minutes']]} /></Field>
    </Card>
    <Card icon="shield" title="Confirmation prompts" sub="Questions the game asks before something that is hard to undo, such as loading a save or starting a new game.">
      <Toggle label="Ask me to confirm" hint="Turn off to skip these prompts. Naming, stand-down and allocation confirmations are controlled elsewhere." on={u.confirmPrompts} onChange={(v: boolean) => up({ confirmPrompts: v })} />
    </Card>
  </>);
}

export function NotificationsExtra({ g }: any) {
  const n = g.settings.notifications; const sd = n.sounds || {};
  const setN = (p: any) => set({ notifications: p });
  const test = () => act({ type: 'NOTIF_TEST', kind: 'crew' });
  return (<>
    <Card icon="bell" title="Routine toasts" sub="Toasts are the small routine updates at the bottom right. Critical banners are never switched off by these preferences.">
      <Toggle label="Enable routine toast notifications" hint="Turn off to stop routine toasts appearing. Banners and critical alerts are unaffected." on={n.toastsEnabled !== false} onChange={(v: boolean) => setN({ toastsEnabled: v })} />
    </Card>
    <Card icon="siren" title="Emergency alerts" sub="Critical banners stay visible regardless of your routine notification preferences.">
      <Field label="Emergency volume" hint="Loudness of emergency and critical alert sounds, on top of the master volume."><input type="range" min={0.2} max={1} step={0.05} value={sd.emergencyVolume ?? 1} onChange={(e) => setN({ sounds: { emergencyVolume: +e.target.value } })} /><b className="mono">{Math.round((sd.emergencyVolume ?? 1) * 100)}%</b></Field>
      <Field label="Emergency acknowledgement behaviour" hint="What happens to a pinned emergency banner once the situation has been dealt with."><Select value={n.ackMode === 'manual' ? 'manual' : 'resolve'} onChange={(v: string) => setN({ ackMode: v })} options={[['resolve', 'Clear automatically when resolved'], ['manual', 'Stay until I acknowledge it']]} /></Field>
      <button className="btn small" onClick={test}>Preview emergency sound</button>
    </Card>
  </>);
}

const prettyTable = (id: string) => ({ resources: 'Resources list', 'ssp-posts': 'SSP standby posts', 'ssp-moves': 'SSP resource movements' } as any)[id] || id.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());
export function Workspace({ g }: any) {
  const s = g.settings, spaces: any[] = s.workspaces || [];
  const [name, setName] = useState(''); const [del, setDel] = useState<any>(null); const [reset, setReset] = useState(false);
  const order: string[] = (s.stackOrder && s.stackOrder.length ? s.stackOrder : STACKS.map((x) => x.key)).filter((k: string) => STACKS.some((x) => x.key === k));
  STACKS.forEach((x) => { if (!order.includes(x.key)) order.push(x.key); });
  const move = (i: number, d: number) => { const o = [...order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; set({ stackOrder: o }); };
  const cols = Object.keys(s.cols || {});
  const when = (t: number) => new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return (<>
    <Card icon="dashboard" title="Default workspace layout" sub="The layout applied every time DispatchX CAD starts. A workspace holds your column widths, stack choices, panel order and map layers.">
      <Field label="Start with"><Select value={s.defaultWorkspace || ''} onChange={(v: string) => set({ defaultWorkspace: v || null })} options={[['', 'Whatever I last used'], ...spaces.map((w) => [w.id, w.name])]} /></Field>
    </Card>
    <Card icon="plus" title="Save current workspace" sub="Take a copy of how things are laid out right now.">
      <form className="row" onSubmit={async (e) => { e.preventDefault(); const r = await act({ type: 'WORKSPACE_SAVE', name }); if (r?.ok) { setName(''); toast('ok', 'Workspace saved.'); } else toast('error', r?.error || 'Could not save.'); }}>
        <input className="search" style={{ marginBottom: 0 }} placeholder="Name this workspace…" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn primary" disabled={!name.trim()}>Save workspace</button></form>
    </Card>
    <Card icon="box" title="Restore saved workspace">
      {!spaces.length && <p className="empty">No saved workspaces yet.</p>}
      {spaces.map((w) => <div className="slot" key={w.id}><span><b>{w.name}</b> <span className="muted">saved {when(w.savedAt)}</span></span>
        <span className="row" style={{ gap: 6 }}><button className="btn small" onClick={async () => { await act({ type: 'WORKSPACE_RESTORE', id: w.id }); toast('ok', `Workspace "${w.name}" restored.`); }}>Restore</button><button className="btn small danger" onClick={() => setDel(w)}>Delete</button></span></div>)}
    </Card>
    <Card icon="stacks" title="Panel positioning" sub="The order the Call Stacks appear in on the Incident Stacks page.">
      {order.map((k, i) => <div className="formrow" key={k}><span><b>{STACKS.find((x) => x.key === k)?.label}</b></span>
        <span className="row" style={{ gap: 6 }}><button className="btn small" disabled={i === 0} aria-label="Move up" onClick={() => move(i, -1)}><Icon n="up" size={13} /></button><button className="btn small" disabled={i === order.length - 1} aria-label="Move down" onClick={() => move(i, 1)}><Icon n="down" size={13} /></button></span></div>)}
      <button className="btn small" onClick={() => set({ stackOrder: null })}>Reset order</button>
    </Card>
    <Card icon="screens" title="Panel sizes" sub="Call Stacks and Resources columns can always be resized by dragging the column edges. Saved widths are listed here.">
      {!cols.length && <p className="empty">No custom column widths saved. Drag a column edge on any table to set one.</p>}
      {cols.map((id) => <div className="formrow" key={id}><span><b>{prettyTable(id)}</b></span><button className="btn small" onClick={() => set({ cols: { [id]: null } })}>Reset widths</button></div>)}
    </Card>
    <Card icon="warn" title="Reset workspace" sub="Back to the default column widths, stack choices, panel order and map layers.">
      <button className="btn danger" onClick={() => setReset(true)}>Reset workspace…</button></Card>
    {del && <Confirm danger title="Delete workspace?" sub={del.name} action="Delete" onClose={() => setDel(null)} onDone={() => { act({ type: 'WORKSPACE_DELETE', id: del.id }); if (s.defaultWorkspace === del.id) set({ defaultWorkspace: null }); setDel(null); }} />}
    {reset && <Confirm title="Reset workspace?" body="Your saved workspaces are kept." action="Reset workspace" onClose={() => setReset(false)} onDone={async () => { await act({ type: 'WORKSPACE_RESET' }); setReset(false); toast('ok', 'Workspace reset.'); }} />}
  </>);
}

export function shrinkImage(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader(); r.onerror = () => rej(new Error('read')); r.onload = () => {
      const img = new Image(); img.onerror = () => rej(new Error('img')); img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; const m = Math.min(img.width, img.height);
        x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 128, 128); res(c.toDataURL('image/jpeg', 0.85));
      }; img.src = String(r.result);
    }; r.readAsDataURL(file);
  });
}
export function Account({ g }: any) {
  const [keyStep, setKeyStep] = useState<any>(null);
  const o = g.operator, u = userPrefs(g), acc = useAccount();
  const [name, setName] = useState(o.name), [user, setUser] = useState(o.username || ''); const [reset, setReset] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const save = async (patch: any, ok: string) => { const r = await act({ type: 'OPERATOR_SET', ...patch }); toast(r?.ok ? 'ok' : 'error', r?.ok ? ok : r?.error || 'Could not save.'); };
  useEffect(() => { setName(o.name); setUser(o.username || ''); }, [o.name, o.username]);
  return (<>
    <Card icon="user" title="Profile">
      <div className="formrow"><span><b>Profile image</b><span className="sub" style={{ display: 'block', margin: 0 }}>Shown beside your name in the top bar. It is stored in the save, not online.</span></span>
        <span className="row" style={{ gap: 10 }}>{o.avatar ? <img className="op-av big" src={o.avatar} alt="Your profile" /> : <span className="op-av big ph"><Icon n="user" size={22} /></span>}
          <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await save({ avatar: await shrinkImage(f) }, 'Profile image updated.'); } catch { toast('error', 'That image could not be read.'); } e.target.value = ''; }} />
          <button className="btn small" onClick={() => file.current?.click()}>Choose image…</button>{o.avatar && <button className="btn small" onClick={() => save({ avatar: '' }, 'Profile image removed.')}>Remove</button>}</span></div>
      <Field label="Display name" hint="Shown in the top bar and recorded as the call taker on incidents you create."><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /><button className="btn small" disabled={!name.trim() || name === o.name} onClick={() => save({ name }, 'Name updated.')}>Save</button></Field>
      <Field label="Username" hint="3 to 24 letters, numbers, dots, dashes or underscores."><input value={user} maxLength={24} onChange={(e) => setUser(e.target.value)} /><button className="btn small" disabled={!user.trim() || user === o.username} onClick={() => save({ username: user }, 'Username updated.')}>Save</button></Field>
      <Field label="Current role" hint="The only role in this version. More arrive with multiplayer."><Select value="both" disabled onChange={() => {}} options={[['both', o.role || 'Call Taker and Dispatcher']]} /></Field>
    </Card>
    <Card icon="clock" title="Shift and tutorial">
      <Field label="Shift" hint="Signing off takes you back to the Shift Sign On page."><span className="muted small">{o.shift ? `Signed on at ${new Date(o.shift.signedOnAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}, desk ${o.shift.desk}` : 'Not signed on'}</span><button className="btn small" onClick={() => window.dispatchEvent(new Event('vc-signoff'))}>Sign off shift</button></Field>
      <Field label="Onboarding" hint="Replay the profile setup, practice call and tour."><button className="btn small" onClick={() => window.dispatchEvent(new Event('vc-onboarding'))}>Replay onboarding</button></Field>
    </Card>
    <Card icon="coins" title="Account information">
      <Field label="Operator ID" hint="Fixed. It can't be changed."><b className="mono">{o.id}</b></Field>
      <Field label="Account created"><b>{o.created ? new Date(o.created).toLocaleDateString('en-GB', { dateStyle: 'long' }) : 'Unknown'}</b></Field>
      <Field label="Credits"><b className="mono">{g.credits.toLocaleString('en-GB')}</b></Field>
      <Field label="Career"><span>Calls handled <b>{g.stats.callsHandled}</b> · Targets met <b>{g.stats.targetsMet + (g.stats.fire?.targetsMet || 0) + (g.stats.police?.targetsMet || 0)}</b> · Targets missed <b>{g.stats.targetsMissed + (g.stats.fire?.targetsMissed || 0) + (g.stats.police?.targetsMissed || 0)}</b></span></Field>
    </Card>
    <Card icon="clock" title="Preferred time zone" sub="Used for the clock and times shown in the CAD. The game itself still runs on UK time.">
      <Field label="Time zone"><Select value={u.tz} onChange={(v: string) => set({ userPrefs: { ...(g.settings.userPrefs || {}), tz: v } })} options={ZONES} /></Field>
    </Card>
    <Card icon="lock" title="Sign-in" sub={acc ? 'This game is linked to your account.' : 'You are playing as a guest. Register or log in to keep an account.'}>
      {acc ? <>
        <Field label="Display name"><b>{acc.displayName}</b></Field>
        <Field label="Username"><b className="mono">{acc.username}</b></Field>
        <Field label="Operator ID"><b className="mono">{acc.operatorId}</b></Field>
        <Field label="Email"><b>{acc.email}</b></Field>
        <Field label="Signed in"><button className="btn small" onClick={async () => { await accounts.logout(); setGuest(false); toast('ok', 'Signed out.'); }}>Sign out</button></Field>
        <Field label="Recovery key"><button className="btn small" onClick={() => setKeyStep('pw')}>Create a new key</button></Field>
      </> : <><p className="muted small" style={{ margin: '0 0 10px' }}>Every account has an email, password, Operator ID, username and display name.</p><button className="btn primary small" onClick={() => { setGuest(false); window.location.reload(); }}>Register or log in</button></>}
    </Card>
    {keyStep === 'pw' && <TextPrompt title="New recovery key" sub="Your old key will stop working." label="Your password" type="password" max={128} action="Create key" onClose={() => setKeyStep(null)} onDone={async (pw: string) => { const r = await accounts.newRecoveryKey(pw); if (!r.ok) { toast('error', r.error || 'Could not create a key.'); return; } setKeyStep({ key: r.recoveryKey }); }} />}
    {keyStep && keyStep.key && <Modal title="Your new recovery key" sub="Shown once. Store it somewhere safe." icon="lock" onClose={() => setKeyStep(null)} footer={<button className="btn primary" onClick={() => setKeyStep(null)}>I have saved it</button>}><p className="mono" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '.1em', textAlign: 'center', margin: 0, userSelect: 'all' }}>{keyStep.key}</p></Modal>}
    {!acc && <Card icon="lock" title="Account management" sub="Reset the guest details used on incidents you create.">
      <button className="btn" onClick={() => setReset(true)}>Reset name, username and image…</button></Card>}
    {reset && <Confirm title="Reset account details?" body="Your display name, username and profile image go back to their defaults. Credits and career totals are kept." action="Reset details" onClose={() => setReset(false)} onDone={async () => { await act({ type: 'OPERATOR_SET', reset: true }); setReset(false); toast('ok', 'Account details reset.'); }} />}
  </>);
}

const AUTO_SECS: [number, string][] = [[5, 'Every 5 seconds'], [15, 'Every 15 seconds'], [30, 'Every 30 seconds'], [60, 'Every minute'], [120, 'Every 2 minutes'], [300, 'Every 5 minutes']];
export function Saves({ g }: any) {
  const [backups, setBackups] = useState<any[]>([]);
  const bk = { enabled: true, minutes: 15, keep: 12, ...(g.settings.backups || {}) };
  const [list, setList] = useState<any[]>([]); const [name, setName] = useState(''); const [busy, setBusy] = useState(false);
  const [newGame, setNewGame] = useState(false); const [ren, setRen] = useState<any>(null);
  const refresh = async () => { try { const l = await window.api.saveList(); setList(Array.isArray(l) ? l : []); } catch { setList([]); } try { const b = await window.api.backupList(); setBackups(Array.isArray(b) ? b : []); } catch { setBackups([]); } };
  useEffect(() => { refresh(); }, []);
  const when = (t: number) => new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const autoAt = g.mapData?.saves?.autoAt; const a = { enabled: true, seconds: 5, ...(g.settings.autosave || {}) };
  const res = (r: any, ok: string) => { toast(r?.ok ? 'ok' : 'error', r?.ok ? ok : r?.error || 'That did not work.'); refresh(); };
  return (<>
    <Card icon="box" title="Save current game" sub="Named saves are extra copies you can go back to.">
      <form className="row" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await window.api.saveCreate(name || `Shift ${new Date().toLocaleString('en-GB')}`); setBusy(false); res(r, 'Game saved'); if (r.ok) setName(''); }}>
        <input className="search" style={{ marginBottom: 0 }} placeholder="Name this save…" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /><button className="btn primary" disabled={busy}>Save now</button></form>
    </Card>
    <Card icon="clock" title="Autosave preferences" sub="The game always saves when you close it.">
      <Toggle label="Autosave while playing" on={a.enabled} onChange={(v: boolean) => set({ autosave: { ...a, enabled: v } })} />
      <Field label="How often"><Select value={a.seconds} disabled={!a.enabled} onChange={(v: string) => set({ autosave: { ...a, seconds: +v } })} options={AUTO_SECS} /></Field>
      <Field label="Last saved"><b>{autoAt ? when(autoAt) : 'Not yet this session'}</b></Field>
      <Field label="Your settings"><span>Appearance, notifications, layouts and other personal settings are stored separately from the game. Loading a save or backup never changes them.</span></Field>
      <Field label="Save version information"><span>This game uses save format <b>{g.version}</b>. Older saves are brought up to date when loaded.</span></Field>
    </Card>
    <Card icon="shield" title="Automatic backups" sub="Copies of your game are kept for you automatically, apart from named saves. A backup is also made when you close the game, load a save or start a new game, so you can always go back.">
      <Toggle label="Make timed backups while playing" on={bk.enabled} onChange={(v: boolean) => set({ backups: { ...bk, enabled: v } })} />
      <Field label="How often"><Select value={bk.minutes} disabled={!bk.enabled} onChange={(v: string) => set({ backups: { ...bk, minutes: +v } })} options={[[5, 'Every 5 minutes'], [15, 'Every 15 minutes'], [30, 'Every 30 minutes'], [60, 'Every hour']]} /></Field>
      <Field label="How many to keep"><Select value={bk.keep} onChange={(v: string) => set({ backups: { ...bk, keep: +v } })} options={[[6, 'The latest 6'], [12, 'The latest 12'], [24, 'The latest 24'], [48, 'The latest 48']]} /></Field>
      <div className="row" style={{ margin: '8px 0' }}><button className="btn small" onClick={async () => res(await window.api.backupNow(), 'Backup made.')}>Back up now</button></div>
      {!backups.length && <p className="empty">No automatic backups yet.</p>}
      {backups.map((m) => (
        <div className="slot" key={m.id}>
          <span><b>{when(m.savedAt)}</b><span className="sub" style={{ display: 'block', margin: 0 }}>{({ timed: 'Timed backup', quit: 'When the game was closed', load: 'Before a save was loaded', newgame: 'Before a new game', manual: 'Made by you' } as any)[m.reason] || 'Backup'} · {m.region} · {m.credits} credits · {m.incidents} open incidents · {m.resources} vehicles</span></span>
          <button className="btn small" onClick={async () => { if (!ask(`Go back to the backup from ${when(m.savedAt)}? Your current shift is backed up first.`)) return; const r = await window.api.backupRestore(m.id); toast(r.ok ? 'ok' : 'error', r.ok ? (r.paused ? 'Backup restored. The game is paused: press Resume when ready.' : 'Backup restored.') : r.error || 'That backup could not be restored.'); refresh(); }}>Restore</button>
        </div>))}
    </Card>
    <Card icon="warn" title="Start a new game" sub="Starts again with one station that you place on the map, 1 SRV, 3 DCAs, 1 OTL and 30,000 credits. Your settings are kept. Named saves are not touched.">
      <button className="btn danger" onClick={() => setNewGame(true)}>Start a new game…</button></Card>
    <Card icon="list" title="Saved games" right={<button className="btn small" onClick={() => pickFile('.json,application/json', async (text, fname) => res(await window.api.saveImport(text, fname.replace(/\.[^.]+$/, '')), 'Save imported. Find it in the list.'))}><Icon n="plus" size={13} /> Import save…</button>}>
      {!list.length && <p className="empty">No named saves yet.</p>}
      {list.map((m) => (
        <div className="slot" key={m.id}>
          <span><b>{m.name}</b><span className="sub" style={{ display: 'block', margin: 0 }}>{when(m.savedAt)} · {m.region} · {m.credits} credits · {m.incidents} open incidents · {m.resources} vehicles · save version {m.version ?? 'unknown'}</span></span>
          <span className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button className="btn small" onClick={async () => { if (!ask(`Load “${m.name}”? Your current shift is replaced (the autosave is overwritten).`)) return; const r = await window.api.saveLoad(m.id); toast(r.ok ? 'ok' : 'error', r.ok ? (r.paused ? 'Loaded. The game is paused: press Resume when ready.' : 'Game loaded') : r.error); }}>Load</button>
            <button className="btn small" onClick={() => setRen(m)}>Rename</button>
            <button className="btn small" onClick={async () => res(await window.api.saveDuplicate(m.id), 'Save duplicated.')}>Duplicate</button>
            <button className="btn small" onClick={async () => { const r = await window.api.saveRead(m.id); if (r.ok) { download(`${m.name}.dispatchx-save.json`, r.text); toast('ok', 'Save exported.'); } else toast('error', r.error); }}>Export</button>
            <button className="btn small danger" onClick={async () => { if (!ask(`Delete “${m.name}”?`)) return; await window.api.saveDelete(m.id); refresh(); }}>Delete</button>
          </span>
        </div>))}
    </Card>
    {ren && <TextPrompt title="Rename save" label="Save name" initial={ren.name} action="Rename" onClose={() => setRen(null)} onDone={async (v: string) => { const r = await window.api.saveRename(ren.id, v); setRen(null); res(r, 'Save renamed.'); }} />}
    {newGame && <Modal title="Start a new game?" icon="warn" tone="warn" sub="This replaces your current shift, including buildings, vehicles and credits." onClose={() => setNewGame(false)}
      footer={<><button className="btn" onClick={() => setNewGame(false)}>Cancel</button><button className="btn danger" onClick={async () => { await act({ type: 'SAVE_RESET' }); setNewGame(false); toast('ok', 'New game started. Place your first station on the map.'); window.location.hash = '#/dashboard'; }}>Start new game</button></>}>
      <p className="sub" style={{ margin: 0 }}>The autosave is overwritten. If you might want this shift back, cancel and use Save now first.</p></Modal>}
  </>);
}
