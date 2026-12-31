import { useEffect, useMemo, useState } from 'react';
import CAT from '../shared/catalog.json';
import { act } from '../store';
import { Icon, toast } from '../ui';
import { Badge } from '../meta';
import { mergedGroups } from '../catalogue';
import logoUrl from '../assets/logo.png';
import { set, Card, Field, Select } from './sx';

export const APP = { name: 'DispatchX CAD', version: '0.10.0', phase: 'Phase 8 in development', build: '2026.12.31.20', released: '31 Dec 2026' };

export function Updates() {
  const [u, setU] = useState<any>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { let off = () => {}; try { window.api.updateState?.()?.then?.(setU); const o = window.api.onUpdate?.(setU); if (typeof o === 'function') off = o; } catch {} return () => off(); }, []);
  if (!u) return <Card icon="up" title="Updates"><p className="empty">Update information is not available here.</p></Card>;
  const when = (t: number) => (t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not yet this session');
  return (<>
    <Card icon="up" title="Updates" sub="DispatchX CAD checks for a newer version on its own and installs it when you close the game. Everyone playing online needs the same version, so keep this on.">
      <Field label="Installed version"><b>{u.current}</b></Field>
      <Field label="Status"><span>{u.message || 'Up to date.'}{u.status === 'downloading' ? ` ${u.percent}%` : ''}</span></Field>
      {u.latest && u.latest !== u.current && <Field label="Newest version"><b>{u.latest}</b></Field>}
      <Field label="Last checked"><span>{when(u.checkedAt)}</span></Field>
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <button className="btn" disabled={!u.supported || busy || u.status === 'checking' || u.status === 'downloading'} onClick={async () => { setBusy(true); const r = await window.api.updateCheck(); setU(r); setBusy(false); }}>Check for updates</button>
        {u.status === 'ready' && <button className="btn primary" onClick={() => window.api.updateInstall()}>Install and restart</button>}
      </div>
    </Card>
  </>);
}

export function SysInfo({ g }: any) {
  const session = useMemo(() => 'S-' + Date.now().toString(36).toUpperCase().slice(-6) + '-' + Math.random().toString(36).slice(2, 5).toUpperCase(), []);
  const groups = mergedGroups(g.catalogue);
  const kv = (k: string, v: any) => <div className="formrow"><span>{k}</span><b className="mono" style={{ textAlign: 'right' }}>{v}</b></div>;
  const mods: [string, boolean][] = [['Call Taking (ECAS 999)', true], ['Dispatch and allocation', true], ['Resources', true], ['Hospitals and transport', true], ['Buildings and Shop', true], ['System Status Plan', true], ['Map', true], ['Multiplayer', false], ['Fire service', true], ['Police service', false]];
  return (<>
    <Card icon="info" title="Application">
      {kv('Application name', APP.name)}{kv('Version number', APP.version + ' (' + APP.phase + ')')}{kv('Build number', APP.build)}{kv('Release date', APP.released)}{kv('Current session identifier', session)}
    </Card>
    <Card icon="map" title="Game">
      {kv('Current operating region', g.region.name)}{kv('Loaded NOC catalogue', `${groups.length} entries, ${groups.filter((x) => x.enabled !== false).length} enabled${(g.catalogue?.custom || []).length ? `, ${(g.catalogue.custom as any[]).length} custom` : ''}`)}
      {kv('Current game state', `${g.clock.paused ? 'Paused' : 'Running'} · ${g.incidents.filter((i: any) => i.status !== 'CLEARED').length} open incidents · ${g.resources.length} vehicles · ${g.stations.length} buildings`)}
      {kv('Screen set-up', g.settings.screenSetup === 'multi' ? 'Multiple screens' : 'Single screen')}
    </Card>
    <Card icon="shield" title="Services" sub="Everything in the game carries a service tag. Fire arrived in Phase 7 and Police in Phase 8.">
      {([['ambulance', 'Ambulance'], ['fire', 'Fire'], ['police', 'Police']] as const).map(([sv, nm]) => { const b = g.stations.filter((x: any) => (x.service || 'ambulance') === sv).length, v = g.resources.filter((x: any) => (x.service || 'ambulance') === sv).length, n = g.incidents.filter((x: any) => x.status !== 'CLEARED' && (x.service || 'ambulance') === sv).length;
        return kv(nm, b || sv === 'ambulance' ? `${b} buildings · ${v} vehicles · ${n} open incidents` : `No buildings yet. ${nm} calls only appear once you build a ${nm.toLowerCase()} station.`); })}
    </Card>
    <Card icon="box" title="Enabled CAD modules"><div className="legend">{mods.map(([n, on]) => <span key={n}><Badge tone={on ? 'green' : 'slate'}>{on ? 'On' : 'Not yet'}</Badge> {n}</span>)}</div></Card>
    <Card icon="map" title="Maps"><p className="sub" style={{ margin: 0 }}>Map tiles and data are cached on disk and requested through a rate-limited queue, so repeated views never hit OpenStreetMap twice.</p></Card>
  </>);
}

type St = 'Planned' | 'In Development' | 'Testing' | 'Completed' | 'On Hold';
const TONE: Record<St, string> = { Planned: 'slate', 'In Development': 'blue', Testing: 'amber', Completed: 'green', 'On Hold': 'red' };
const ITEMS: [string, string, St][] = [
  ['Phases 1 to 5', 'Shell, real map, ECAS triage, economy, shop, callers, Auto Call Taking, C1 Auto Allocation, accounts and onboarding', 'Completed'],
  ['Phase 6', 'Automatic backups, personal settings kept apart from saves, Windows installer, automatic updates with an update pop-up, map tile source choice, DispatchX CAD rename', 'Completed'],
  ['Phase 7 · Stage 1', 'Service tags and Required Services checks', 'Completed'],
  ['Phase 7 · Stage 2', 'Fire buildings and vehicles in the Shop', 'Completed'],
  ['Phase 7 · Stage 3', 'Fire incidents, stacks and dispatching, with the Ambulance / Fire switcher', 'Completed'],
  ['Phase 7 · Stage 4', 'Linked incidents for joint jobs', 'Completed'],
  ['Phase 7 · Stage 5', 'Fire call taking: the "Which service do you need?" step and the fire question flow', 'Completed'],
  ['Phase 7 · Stage 6', 'Overhaul polish', 'Completed'],
  ['Phase 8 · Stage 1', 'Police buildings and vehicles in the Shop', 'Testing'],
  ['Phase 8 · Stage 2', 'Police incidents, stacks and dispatching, with the five grades', 'Planned'],
  ['Phase 8 · Stage 3', 'Custody', 'Planned'],
  ['Phase 8 · Stage 4', 'Timed calls: Response24 and Scheduled Appointments', 'Planned'],
  ['Phase 8 · Stage 5', 'Linked incidents across all three services', 'Planned'],
  ['Phase 8 · Stage 6', 'Police call taking', 'Planned'],
  ['Phase 8 · Stage 7', 'Overhaul polish', 'Planned'],
  ['Phase 9', 'Online Multiplayer Development: sessions of up to 25 players, host roles and permissions, shared team incidents', 'Planned'],
  ['Phase 10', 'Apple (Mac) Development. Mac only for now, no mobile', 'Planned'],
  ['Specialist incidents', 'Special jobs for IRU, ATV, MCU, ACU and WV vehicles', 'Planned'],
  ['HEMS', 'Air ambulance vehicles for the HEMS base', 'On Hold'], ['Triage scoring', 'Feedback on how well each call was triaged', 'Planned'],
  ['Hosting and website', 'Game server for online sessions, plus a website for the launch, gameplay preview and downloads', 'Planned'],
];
const ISSUES = ['The free OpenStreetMap tile server is fine for one player. Before the game is shared widely, choose a hosted source in Settings, Map & Region, with a key.', 'Windows Smart App Control can block an unsigned installer. A code-signing certificate is needed before a public release.', 'The Urgent (URG) response target is a placeholder of 4 hours.', 'Specialist vehicles can be bought and sent to any job, but have no jobs of their own yet.', 'The HEMS base can be built, but no vehicles use it yet.', 'Credit earnings against shop prices have not been balanced.'];
const UPCOMING = ['Phase 7, Stage 3: fire incidents, stacks and dispatching.', 'Add Urgent and Category 5 to quick incident creation.', 'Tune spacing in the ECAS and incident windows.', 'Pace credit earning against prices.', 'More callers and addresses to reduce repeats.'];
const MILESTONES: [string, string, boolean][] = [['Playable single-player CAD', 'Phases 1 to 3', true], ['Economy and shop', 'Phase 4', true], ['Accounts and onboarding', 'Phase 5', true], ['Installer and automatic updates', 'Phase 6', true], ['Fire Service', 'Phase 7', false], ['Police Service', 'Phase 8', false], ['Online multiplayer', 'Phase 9', false], ['Mac version', 'Phase 10', false], ['Public release', 'Website, hosting and a signed installer', false]];

export function Roadmap({ g }: any) {
  const sug: { id: string; text: string; at: number }[] = g.settings.suggestions || [];
  const [text, setText] = useState(''); const [f, setF] = useState('all');
  const by = (s: St) => ITEMS.filter((i) => i[2] === s);
  const sec = (title: string, st: St[]) => { const rows = ITEMS.filter((i) => st.includes(i[2])); return (
    <Card icon="flame" title={title}>{!rows.length && <p className="empty">Nothing here right now.</p>}
      {rows.map(([n, t, s]) => <div className="queue-row" key={n}><Badge tone={TONE[s]}>{s}</Badge><b>{n}</b><span className="muted">{t}</span></div>)}</Card>); };
  return (<>
    <Card icon="star" title="Current development phase"><div className="row" style={{ gap: 10 }}><Badge tone="blue">Phase 8 · Stage 1</Badge><span>Police Service Integration has started, in seven stages. Stage 1 adds police buildings and vehicles to the Shop, the Extra Cells upgrade, and Police in the service switcher. Fire Service Integration (Phase 7) is complete. Phase 9 is online multiplayer and Phase 10 is the Mac version.</span></div>
      <div className="legend" style={{ marginTop: 10 }}>{(['Planned', 'In Development', 'Testing', 'Completed', 'On Hold'] as St[]).map((s) => <span key={s}><Badge tone={TONE[s]}>{s}</Badge></span>)}</div></Card>
    {sec('Features in development', ['In Development', 'Testing'])}{sec('Planned features', ['Planned'])}{sec('Completed features', ['Completed'])}{sec('On hold', ['On Hold'])}
    <Card icon="warn" title="Known issues">{ISSUES.map((i) => <div className="queue-row" key={i}><Badge tone="red">Known</Badge><span>{i}</span></div>)}</Card>
    <Card icon="up" title="Upcoming improvements">{UPCOMING.map((i) => <div className="queue-row" key={i}><Badge tone="blue">Next</Badge><span>{i}</span></div>)}</Card>
    <Card icon="ok" title="Development milestones">{MILESTONES.map(([n, w, d]) => <div className="queue-row" key={n}><Badge tone={d ? 'green' : 'slate'}>{d ? 'Reached' : 'Ahead'}</Badge><b>{n}</b><span className="muted">{w}</span></div>)}</Card>
    <Card icon="edit" title="Feature suggestions" sub="Keep a list of ideas here. They are saved with your settings.">
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; set({ suggestions: [{ id: String(Date.now()), text: text.trim().slice(0, 200), at: Date.now() }, ...sug].slice(0, 50) }); setText(''); toast('ok', 'Suggestion added.'); }}>
        <input className="search" style={{ marginBottom: 0 }} placeholder="Describe an idea…" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} /><button className="btn primary" disabled={!text.trim()}>Add</button></form>
      {!sug.length && <p className="empty">No suggestions yet.</p>}
      {sug.map((x) => <div className="queue-row" key={x.id}><span style={{ flex: 1 }}>{x.text}</span><span className="muted small">{new Date(x.at).toLocaleDateString('en-GB')}</span><button className="iconbtn" aria-label="Remove suggestion" onClick={() => set({ suggestions: sug.filter((y) => y.id !== x.id) })}><Icon n="x" size={13} /></button></div>)}
    </Card>
  </>);
}

type Cat = 'New features' | 'Improvements' | 'Bug fixes' | 'Interface changes' | 'Configuration changes';
const REL: { v: string; date: string; items: [Cat, string][] }[] = [
  { v: '0.10.0', date: '31 Dec 2026', items: [['New features', 'Phase 8, Stage 1: eight police buildings and eleven police vehicles in the Shop, with a Police tab beside Ambulance and Fire'], ['New features', 'The first police station that takes calls (Neighbourhood, Police or Command) comes with two Incident Response Vehicles, free'], ['New features', 'Custody Suites have 10 cells, and a new Extra Cells upgrade adds 5 more (up to three times)'], ['New features', 'Police appears in the top-bar switcher, and on Resources, the Map and Buildings, once you own a police building'], ['Configuration changes', 'Police does not generate calls yet. Until you build a police building, the game is exactly as it was']] },
  { v: '0.9.3', date: '31 Dec 2026', items: [['New features', 'Phase 7, Stage 6, the overhaul polish: fire keeps its own response times and targets on the Dashboard, and Career statistics add both services together'], ['Bug fixes', 'Fire stations on the Map now say Fire Station and Fire in their pop-up, not Ambulance, and fire routes are drawn in red'], ['Bug fixes', 'A fire incident no longer shows patient rows, and it keeps the call transcript, in its Incident Details'], ['Configuration changes', 'Long test runs with ambulance and fire together found no faults: nothing stuck, no mixed-up vehicles and no crew sent to hospital']] },
  { v: '0.9.2', date: '31 Dec 2026', items: [['Configuration changes', 'Call taking takes the colour of the service on the call. A fire call uses red for the speech bubbles, tabs and accents. Ambulance stays green, and Police will be blue']] },
  { v: '0.9.1', date: '31 Dec 2026', items: [['New features', 'Phase 7, Stage 5: once you own a fire station, every 999 call starts with "Which service do you need?". Ambulance calls carry on as before'], ['New features', 'Fire calls ask six questions, then follow-up questions for the incident type. Answers can change the type, raise the grade, set Persons Reported and show hazard flags'], ['New features', 'The fire incident appears as soon as the address and what has happened are known, so crews can be sent while the call carries on'], ['New features', 'If someone is hurt or trapped, a linked ambulance incident is created, as long as an ambulance station covers the area'], ['New features', 'Fire calls ring in with the ambulance ones when calls are automatic. Call Volume has a button to ring a fire call now'], ['Configuration changes', 'Until you build a fire station, call taking is exactly as it was']] },
  { v: '0.9.0', date: '31 Dec 2026', items: [['New features', 'Phase 7, Stage 4: a fire job with people hurt or trapped (persons reported, trapped in a vehicle, person in water, building collapse) now also creates a linked ambulance incident at the same address'], ['New features', 'Linked incidents show a Linked badge in the stacks, a Linked chip in the incident window that opens the other incident, and a note on the Map'], ['New features', 'Each half has its own stack, target and credits. The call credit is paid once. When one half closes, the other one gets a note in its timeline'], ['Configuration changes', 'No linked ambulance incident is made if you have no ambulance station']] },
  { v: '0.8.5', date: '31 Dec 2026', items: [['Bug fixes', 'The top-bar service switch is now the same height as the other top-bar buttons'], ['Bug fixes', 'On the Resources page the search bar shrinks to leave room, so the service buttons show in full']] },
  { v: '0.8.4', date: '31 Dec 2026', items: [['Configuration changes', 'The Ambulance / Fire switch now sits between the screens button and the notifications button in the top bar'], ['New features', 'The Resources page has its own Ambulance / Fire buttons, so you can show both resource stacks at once. Each window remembers its choice, and one service always stays on show']] },
  { v: '0.8.3', date: '31 Dec 2026', items: [['Bug fixes', 'A fire station can now be built close to an ambulance station or hospital. The 120 m gap only applies between buildings of the same service, and different services need just 25 m'], ['Bug fixes', 'The "Too close" message now says how far away the nearest building is']] },
  { v: '0.8.2', date: '31 Dec 2026', items: [['New features', 'Phase 7, Stage 3: fire incidents with three grades (Emergency, Prompt, Non-Emergency), their own stacks and dispatching, and an Ambulance / Fire switch in the top bar'], ['New features', 'Full attendance: any suitable appliance can start a job, work is slower until the rest arrive, and full attendance pays a bonus. Essential vehicles such as the Rescue Pump are still required'], ['New features', 'On-call crews take two to three extra minutes to go mobile'], ['New features', 'Persons Reported calls sort to the top of their grade'], ['New features', 'A button in Call Volume creates a fire incident at once'], ['Configuration changes', 'Fire incidents never appear unless a fire station that takes calls is owned']] },
  { v: '0.8.1', date: '31 Dec 2026', items: [['New features', 'Phase 7, Stage 2: seven fire buildings and thirteen fire vehicles in the Shop, with an Ambulance / Fire switch'], ['New features', 'The first fire station that takes calls comes with one pump, free: a Rescue Pump, or a Water Pump for an On-Call Fire Station'], ['New features', 'Fire buildings and vehicles show on the Map, Buildings and Resources pages'], ['Configuration changes', 'Dashboard, Standby Posts and ambulance dispatch only count ambulance vehicles; a fire vehicle cannot be sent to an ambulance incident']] },
  { v: '0.8.0', date: '31 Dec 2026', items: [['New features', 'Phase 7, Stage 1: every building, vehicle and incident now carries a service tag (Ambulance, with Fire to follow)'], ['New features', 'Required Services check: an incident that needs another service only generates when you have a covering building for it'], ['Configuration changes', 'Roadmap rewritten for Phases 7 to 10; Settings, About, System has a Services card'], ['Bug fixes', 'Older saves load as ambulance-only and play exactly as before']] },
  { v: '0.7.7', date: '31 Dec 2026', items: [['Bug fixes', 'Update pop-up: the game now looks for updates every 10 minutes and when you return to the window, instead of every 4 hours'], ['Bug fixes', 'A downloaded update can no longer be forgotten by a later check']] },
  { v: '0.7.6', date: '31 Dec 2026', items: [['Configuration changes', 'Roadmap and build phases updated: Phase 6 details, Phase 7 online multiplayer plan, Police and Fire, hosting and website, and new milestones'], ['Configuration changes', 'Interim release to test the update pop-up']] },
  { v: '0.7.5', date: '31 Dec 2026', items: [['New features', 'When a new version is found while the game is open, a pop-up appears on the main screen: first showing the download, then offering Install and restart or Later'], ['Bug fixes', 'Installing an update no longer shows the installer window, and the game reopens by itself']] },
  { v: '0.7.4', date: '31 Dec 2026', items: [['Configuration changes', 'Update test: this version was delivered through automatic updates']] },
  { v: '0.7.3', date: '31 Dec 2026', items: [['New features', 'Choose where the map pictures come from in Settings, Map & Region: OpenStreetMap, Geoapify or MapTiler (free key), or your own tile address. There is a Test button, and the game falls back to OpenStreetMap if a key is missing'], ['Configuration changes', 'Phase 6 complete']] },
  { v: '0.7.2', date: '31 Dec 2026', items: [['Interface changes', 'VECTOR CAD is now DispatchX CAD. The new name is used across the game, the installer and the shortcuts'], ['Improvements', 'Saves, backups, accounts and settings from VECTOR CAD are copied across automatically the first time DispatchX CAD starts. The originals are left untouched']] },
  { v: '0.7.1', date: '23 Dec 2026', items: [['New features', 'Automatic backups: timed copies of your game, plus one when you close the game, load a save or start a new game. Restore any of them in Settings, Account & Saves'], ['Improvements', 'Personal settings (appearance, notifications, layouts, column widths) are now stored apart from the game, so loading a save or backup never changes them and saves no longer carry them'], ['New features', 'Windows installer set-up with the VECTOR CAD icon, a desktop shortcut and a Start menu entry (built with npm run dist:win)'], ['New features', 'Automatic updates: the installed game checks for a newer version, downloads it and installs it when you close the game. See Settings, About & Updates']] },
  { v: '0.7.0', date: '23 Dec 2026', items: [['Configuration changes', 'Phase 5 complete. Roadmap updated: Phases 4 and 5 are marked Completed and Phase 6 (Save Polish, hosted map tiles, Windows Installer) is next']] },
  { v: '0.6.20', date: '23 Dec 2026', items: [['Improvements', 'Map tiles are now only loaded when you look at them. Pre-loading around new incidents was removed to follow the OpenStreetMap tile usage policy']] },
  { v: '0.6.19', date: '23 Dec 2026', items: [['Improvements', 'A resource At Post can now be sent To Post, to cover a different standby post'], ['Improvements', 'Sending a resource To Post is temporary cover only: its base building no longer changes. Use Change base in Buildings to move it permanently'], ['Improvements', 'Settings tidied: 20 pages cut to 13. Accessibility, Workspaces, Saves, Operational Statuses, Changelog, Roadmap and Credits are now tabs inside related pages, and duplicated options (region, reduce motion, status list) were removed']] },
  { v: '0.6.18', date: '23 Dec 2026', items: [['New features', 'Change a vehicle\'s base: open it in Buildings and choose Change base. It keeps its status and is not sent there'], ['New features', 'Icon library for buildings: set an icon for each building type in Settings, Buildings Management. Icons show on the map and in the building and hospital pages'], ['Bug fixes', 'Choosing a building icon now updates the map marker straight away'], ['Improvements', 'A resource already travelling to a post can be sent to a different post without changing its status'], ['Improvements', 'Stroke/Neurological title restored in the Nature of Call Catalogue']] },
  { v: '0.6.17', date: '23 Dec 2026', items: [['Improvements', 'Nature of Call Catalogue tidied: severity suffixes removed from titles, requested renames applied, duplicates merged (the serious version now appears as a hidden escalation) and N numbers renumbered with no gaps'], ['Improvements', 'Road traffic collisions now happen on real main roads: motorways, A roads and B roads for major collisions, and A and B roads for pedestrian, cyclist, motorcyclist and animal collisions'], ['Improvements', 'Resources required now depends on what is wrong: cardiac arrest and major trauma need at least two, a major RTC three, chest pain one']] },
  { v: '0.6.16', date: '23 Dec 2026', items: [['Improvements', 'Incident window header now shows the incident address and the resources required, with how many are allocated']] },
  { v: '0.6.15', date: '22 Dec 2026', items: [['New features', 'Buildings: drag vehicles to re-order the parking spaces and the vehicle list, or sort them by callsign, type or status. The order is saved per building']] },
  { v: '0.6.14', date: '22 Dec 2026', items: [['Bug fixes', 'Urgent Non-Emergency incidents show URG on the map marker and pop-up instead of Category 5'], ['Bug fixes', 'Vehicles are never taken out of service automatically when they reach a post. They stay At Post and top up slowly, or faster with on-site facilities'], ['Improvements', 'Resources screen shows the out of service reason, for example OOS Unavailable - Manager On-Call'], ['Improvements', 'Out of service reasons updated: Manager On-Call and Other added where they were missing']] },
  { v: '0.6.13', date: '22 Dec 2026', items: [['Improvements', 'Credit rewards raised again, about two and a half times the earlier amounts'], ['Improvements', 'Notification history removed from the Notifications settings page'], ['Bug fixes', 'Layout cards in Appearance settings were squeezed and clipped; they now wrap to fit'], ['Bug fixes', 'Top bar no longer pushes the Operator button off the screen on narrower windows']] },
  { v: '0.6.12', date: '22 Dec 2026', items: [['New features', 'Call areas now follow your stations: build a station somewhere new, such as Medway, and calls start appearing around it. Set the distance in Settings, Service area'], ['Improvements', 'As-the-crow-flies lines are bolder and easier to see zoomed out'], ['Improvements', 'New Callsign column in the Call Stacks'], ['Bug fixes', 'Black area at the bottom of the incident window when scrolled; fixed']] },
  { v: '0.6.11', date: '22 Dec 2026', items: [['Improvements', 'Loading screen: vehicles replaced by incident markers that pop up over the skyline and fade, and it now shows for about 6 seconds']] },
  { v: '0.6.10', date: '22 Dec 2026', items: [['Improvements', 'Immersive loading screen: animated VECTOR CAD title, a night skyline with blue-light emergency vehicles driving along the road, and a progress card for each CAD module']] },
  { v: '0.6.9', date: '22 Dec 2026', items: [['New features', 'Loading screen when the application opens'], ['Improvements', 'End Shift in the Operator menu is now amber']] },
  { v: '0.6.8', date: '22 Dec 2026', items: [['New features', 'End Shift in the Operator menu: confirm, see a shift summary (calls, incidents, hospital and on-scene outcomes, targets, response time, credits), then close the application']] },
  { v: '0.6.7', date: '22 Dec 2026', items: [['Improvements', 'Missing a response target no longer costs any credits'], ['Improvements', 'Completing an incident now earns 200 credits']] },
  { v: '0.6.6', date: '22 Dec 2026', items: [['Improvements', 'Hospital diverts now last about 10 minutes (8 to 12)'], ['Improvements', 'Resource hover: status, then incident number, then road distance and ETA'], ['Improvements', 'Credit rewards roughly doubled for calls, targets met, correct transport, completed incidents and pre-alerts'], ['New features', 'Discharging a patient on scene now earns 50 credits and never costs any']] },
  { v: '0.6.5', date: '22 Dec 2026', items: [['Improvements', 'The call taker name on an incident now shows your Operator ID'], ['Improvements', 'Removed the two ECAS items from the pre-shift checklist'], ['Improvements', 'Transport decisions now depend on the complaint and the patient: chest pain always needs hospital, a fall with no injury usually does not'], ['Improvements', 'Resource hover shows its current status at the top'], ['Bug fixes', 'A resource stood down by hand now goes to Clear where it is and waits for its next task, instead of driving back to post']] },
  { v: '0.6.4', date: '22 Dec 2026', items: [['New features', 'The game opens full screen on the login page. Press F11 to switch, and turn it off in Settings'], ['New features', 'Calls Waiting badge in the top bar, which pulses red at 3 or more ringing calls'], ['Improvements', 'The Unallocated badge pulses red at 6 or more incidents'], ['Improvements', 'Ringing calls slowly pulse red until they are answered'], ['Improvements', 'Resource hover shows route distance and ETA only'], ['Improvements', 'Notifications clear themselves after 5 minutes'], ['Bug fixes', 'The building pop-out on the map displayed huge dark boxes; fixed']] },
  { v: '0.6.3', date: '22 Dec 2026', items: [['Improvements', 'Log Out is now shown in red'], ['Improvements', 'The Dashboard greeting shows your Operator ID, for example Good evening, Operator 6941']] },
  { v: '0.6.2', date: '22 Dec 2026', items: [['New features', 'The Operator button now opens a menu with Account and Log Out'], ['Bug fixes', 'A single responder left on scene after an ambulance conveys the patient now goes to Clear and waits where it is, instead of driving back to post'], ['Bug fixes', 'Dashboard no longer glitches when scrolling after changing the layout'], ['Improvements', 'Removed the Live Map widget from the Dashboard and Dispatch History from Dispatch Preferences']] },
  { v: '0.6.1', date: '22 Dec 2026', items: [['New features', 'Dashboard rebuilt as live widgets: drag to re-order, resize from the corner, remove or add widgets, and reset the layout'], ['New features', 'New widgets: live map, waiting incidents with target timers, demand chart, hospital load, shift card and quick actions'], ['Improvements', 'The top bar shows your Operator ID, for example Operator 6941'], ['Improvements', 'Login, Register, Sign On and Onboarding now use the same rounded squircle corners as the rest of the app'], ['Improvements', 'Onboarding welcome page now reads Join UK Dispatch Control Room']] },
  { v: '0.6.0', date: '22 Dec 2026', items: [['New features', 'Shift Sign On page: confirm your Operator ID, choose a role and desk, complete the pre-shift checks and sign on'], ['New features', 'Onboarding after registering: profile, preferences, a guided practice call and a tour of how the game works'], ['New features', 'Settings, Account: sign off your shift or replay the onboarding at any time'], ['Improvements', 'Login now goes Login, Shift Sign On, game. Registering goes Register, Onboarding, game'], ['Improvements', 'Login backdrop: tag colours and spacing tidied, with the live feed kept clear of the rounded corner']] },
  { v: '0.5.1', date: '22 Dec 2026', items: [['New features', 'Register and log in pages with a live aerial city view: incidents and ambulance, response car, police and fire markers drive along glowing routes'], ['New features', 'Three-step registration with live checks, a password strength meter and a one-time recovery key'], ['New features', 'Forgot password: reset with your recovery key. Create a new key any time from Settings, Account'], ['New features', 'Continue as guest, with Register or log in available later from Settings'], ['Improvements', 'Caller library expanded: hundreds of age-appropriate names, 260 surnames, more relationships and places, so callers rarely repeat']] },
  { v: '0.5.0', date: '22 Dec 2026', items: [['New features', 'Auto Call Taking: calls arrive already triaged as incidents, so you only allocate and dispatch'], ['New features', 'Configurable call volume: peak periods, quiet spells, surges, and start-one-now buttons'], ['New features', 'C1 auto allocation: the nearest suitable vehicle is sent to a new Category 1 incident (3, 6 then 10 mile search)'], ['Improvements', 'Stations and hospitals show their real street address'], ['Improvements', 'Resource shifts can be switched off, extended, ended early or started early'], ['Interface changes', 'Map markers no longer move; click for a pop-out, double click for details']] },
  { v: '0.4.9', date: '19 Dec 2026', items: [['New features', 'Editable Nature of Call catalogue: create, edit, delete, enable, import, export and restore'], ['New features', 'Workspaces: save, restore and reset layouts; panel order'], ['New features', 'Save rename, duplicate, export and import; autosave preferences'], ['New features', 'Call history, keyboard shortcuts, profile image, username and time zone'], ['Improvements', 'SSP demand level now follows the unallocated count automatically'], ['Interface changes', 'SSP map removed; resource movements table can be hidden'], ['Configuration changes', 'Settings pages rebuilt around the new contents list']] },
  { v: '0.4.4', date: '19 Dec 2026', items: [['New features', 'System Status Plan screen with standby posts, demand levels and cover plans'], ['Interface changes', 'Settings hub redesigned with icons, colours and a side menu']] },
  { v: '0.4.3', date: 'Dec 2026', items: [['Interface changes', 'Redesigned Shop, Hospitals and Buildings screens'], ['Configuration changes', 'The player builds the first hospital'], ['Improvements', 'Notifications can be cleared one by one']] },
  { v: '0.4.2', date: 'Dec 2026', items: [['Interface changes', 'Two-row top bar'], ['Bug fixes', 'Saves page now has Start a new game']] },
  { v: '0.4.1', date: 'Dec 2026', items: [['New features', 'Economy: credits, shop, buildings, vehicles, staggered shifts, End of Shift, fuel and servicing']] },
  { v: '0.3', date: 'Dec 2026', items: [['New features', 'ECAS call taking and triage, notifications and themes, transport and conveyance'], ['Bug fixes', 'Wrong destination now delays the crew instead of turning the patient away']] },
  { v: '0.2', date: 'Dec 2026', items: [['New features', 'Real map data, road routing, incidents and allocation']] },
  { v: '0.1', date: 'Dec 2026', items: [['New features', 'Application shell, shared game state and multi-window sync']] },
];
const CATS: Cat[] = ['New features', 'Improvements', 'Bug fixes', 'Interface changes', 'Configuration changes'];
export function Changelog() {
  const [q, setQ] = useState(''); const [cf, setCf] = useState('all');
  const rows = REL.map((r) => ({ ...r, items: r.items.filter(([c, t]) => (cf === 'all' || c === cf) && (r.v + ' ' + r.date + ' ' + t + ' ' + c).toLowerCase().includes(q.toLowerCase())) })).filter((r) => r.items.length);
  return (<>
    <Card icon="search" title="Release history"><div className="row" style={{ flexWrap: 'wrap' }}><input className="search" style={{ marginBottom: 0, width: 300 }} placeholder="Search previous releases…" value={q} onChange={(e) => setQ(e.target.value)} />
      <select value={cf} onChange={(e) => setCf(e.target.value)}><option value="all">All kinds of change</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div></Card>
    {!rows.length && <div className="card"><p className="empty">No releases match.</p></div>}
    {rows.map((r) => <div className="card" key={r.v}><div className="row" style={{ gap: 8 }}><h2 style={{ margin: 0 }}>Version {r.v}</h2><span className="muted">{r.date}</span></div>
      {CATS.filter((c) => r.items.some((i) => i[0] === c)).map((c) => <div key={c}><div className="sub-h">{c}</div><ul className="log-ul">{r.items.filter((i) => i[0] === c).map((i) => <li key={i[1]}>{i[1]}</li>)}</ul></div>)}</div>)}
  </>);
}

export function About() {
  const links: [string, string][] = [['OpenStreetMap', 'https://www.openstreetmap.org'], ['Leaflet', 'https://leafletjs.com'], ['OSRM routing', 'https://project-osrm.org'], ['Nominatim', 'https://nominatim.org'], ['Electron', 'https://www.electronjs.org'], ['React', 'https://react.dev']];
  return (<>
    <div className="card about-hero"><img className="logo big" src={logoUrl} alt="DispatchX CAD logo" /><div><h2 style={{ margin: 0 }}>DispatchX CAD</h2><div className="muted">Version {APP.version} · {APP.phase} · build {APP.build}</div>
      <p className="sub">A realistic desktop game based on the UK ambulance 999 computer-aided dispatch system. You are the call taker and the dispatcher: answer calls, triage, create incidents and send the right resources.</p></div></div>
    <Card icon="users" title="Development credits and contributors"><Field label="Concept, design and direction"><b>The DispatchX CAD project owner</b></Field><Field label="Engineering"><b>Built with Claude, by Anthropic</b></Field>
      <p className="sub">ECAS (Emergency Call Assessment System – 999) is the game's own triage system. It is not NHS Pathways.</p></Card>
    <Card icon="heart" title="Acknowledgements"><p className="sub" style={{ margin: 0 }}>Map data © OpenStreetMap contributors. Routing by OSRM. Addresses by Nominatim. Maps drawn with Leaflet. Built with Electron and React.</p></Card>
    <Card icon="box" title="Asset credits"><p className="sub" style={{ margin: 0 }}>Map tiles and data: © OpenStreetMap contributors, available under the Open Database Licence. Interface icons and artwork are made for DispatchX CAD.</p></Card>
    <Card icon="shield" title="Licence information"><p className="sub" style={{ margin: 0 }}>DispatchX CAD is a private project and no licence for it has been chosen yet. The components it is built from keep their own licences, including Leaflet (BSD-2-Clause), React and Electron (MIT) and OpenStreetMap data (ODbL).</p></Card>
    <Card icon="pin" title="Project links">{links.map(([n, u]) => <div className="formrow" key={n}><span><b>{n}</b> <span className="mono muted">{u}</span></span><button className="btn small" onClick={() => navigator.clipboard?.writeText(u).then(() => toast('ok', 'Link copied.'))}>Copy link</button></div>)}</Card>
  </>);
}
