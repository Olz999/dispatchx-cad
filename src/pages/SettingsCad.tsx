import { useMemo, useState } from 'react';
import CAT from '../shared/catalog.json';
import BANK from '../shared/triage-bank.json';
import { act, STACKS } from '../store';
import { Icon, Modal, toast, ask, STATUS_KEY, statusLabel } from '../ui';
import { Tile, BLD, VEH, Badge, bldMeta, ICON_LIBRARY, BUILDING_TYPES } from '../meta';
import { CAT_COLOURS, catName } from '../themes';
import { COVER, POST_CODES } from '../sspCalc';
import { mergedGroups, baseGroup, groupName } from '../catalogue';
import { bname, vname } from './Shop';
import { CallVolume, AutoTakingToggle } from './CallVolume';
import { set, Toggle, Seg, Field, Card, Select, Confirm, download, pickFile } from './sx';

export function CadRegion({ g }: any) {
  return (
    <Card icon="map" title="Operating region" sub="Where the game is played. Change region on the Map & Region page.">
      <Field label="Region"><b>{g.region.name}</b></Field>
      <Field label="Operating area"><span>{g.region.radiusKm} km around the centre</span><a className="btn small" href="#/settings/maps">Change region…</a></Field>
    </Card>);
}
export function CadViews({ g }: any) {
  const v = { shown: {} as any, sort: 'cat', hideEmpty: false, ...(g.settings.stacksView || {}) };
  const sv = (p: any) => set({ stacksView: { ...v, ...p } });
  return (<>
    <Card icon="stacks" title="Default operational views" sub="How the Incident Stacks page opens.">
      <Field label="Outstanding incident sorting"><Select value={v.sort} onChange={(x: string) => sv({ sort: x })} options={[['cat', 'Category, then oldest'], ['oldest', 'Oldest first'], ['newest', 'Newest first'], ['elapsed', 'Longest running'], ['location', 'Location A–Z']]} /></Field>
      <Toggle label="Hide empty stacks" on={v.hideEmpty} onChange={(x: boolean) => sv({ hideEmpty: x })} />
      <div className="sub" style={{ margin: '8px 0 2px' }}>Stacks shown</div>
      <div className="trustgrid">{STACKS.map((st) => <label className="check" key={st.key}><input type="checkbox" checked={v.shown[st.key] !== false} onChange={(e) => sv({ shown: { ...v.shown, [st.key]: e.target.checked } })} />{st.label}</label>)}</div>
    </Card>
    <Card icon="screens" title="Shared session settings" sub="Settings that affect every window of this game.">
      <Field label="Screen set-up"><b>{g.settings.screenSetup === 'multi' ? 'Multiple screens' : 'Single screen'}</b><a className="btn small" href="#/settings/user">Change…</a></Field>
      <Toggle label="Pause the game when a save is loaded" hint="So you can get your bearings before time moves on." on={g.settings.pauseOnLoad !== false} onChange={(v: boolean) => set({ pauseOnLoad: v })} />
      <p className="sub">With several windows open they stay in step in real time, and only one of them plays alert sounds so nothing doubles up.</p>
    </Card>
  </>);
}

export function CallTakingExtra({ g }: any) {
  const u = { shortcuts: true, keyAnswer: 'a', keyOpen: 'o', ...(g.settings.userPrefs || {}) };
  const ch = { show: true, count: 10, ...(g.settings.callHistory || {}) };
  const up = (p: any) => set({ userPrefs: { ...(g.settings.userPrefs || {}), ...p } });
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => [l, l.toUpperCase()]);
  return (<>
    <Card icon="phone" title="Auto Call Taking" sub="Skip call taking. Fully triaged incidents arrive on the unallocated stack and you only allocate and dispatch.">
      <AutoTakingToggle g={g} />
    </Card>
    <Card icon="clock" title="Call volume" sub="How many calls arrive, including quiet spells, peak periods and surges. Applies to Auto Call Taking and to automatic call generation.">
      <CallVolume g={g} />
    </Card>
    <Card icon="settings" title="Call-taking keyboard shortcuts" sub="Work on any page. Hold Alt and press the letter.">
      <Toggle label="Enable keyboard shortcuts" on={u.shortcuts} onChange={(v: boolean) => up({ shortcuts: v })} />
      <Field label="Answer the next ringing call" hint="Answers the call that has rung longest and opens it."><b>Alt +</b><Select value={u.keyAnswer} disabled={!u.shortcuts} onChange={(v: string) => up({ keyAnswer: v })} options={letters} /></Field>
      <Field label="Open the current call" hint="Jumps back to the call you are handling."><b>Alt +</b><Select value={u.keyOpen} disabled={!u.shortcuts} onChange={(v: string) => up({ keyOpen: v })} options={letters} /></Field>
    </Card>
    <Card icon="list" title="Call history display" sub="A list of recently finished calls on the Call Taking page.">
      <Toggle label="Show recent calls" on={ch.show} onChange={(v: boolean) => set({ callHistory: { ...ch, show: v } })} />
      <Field label="How many to show"><Select value={ch.count} disabled={!ch.show} onChange={(v: string) => set({ callHistory: { ...ch, count: +v } })} options={[5, 10, 20, 50].map((n) => [n, String(n)])} /></Field>
    </Card>
  </>);
}

export function DispatchPrefs({ g }: any) {
  const d = { confirmAllocate: true, showReallocatable: true, showOverride: true, crewFlash: true, ...(g.settings.dispatch || {}) };
  const setD = (p: any) => set({ dispatch: p });
  const v = { sort: 'cat', hideEmpty: false, ...(g.settings.stacksView || {}) };
  const hist = (g.events || []).filter((x: any) => /allocat|stood down|mobile|transport|standby|assigned|convey/i.test(x.text || '')).slice(0, 30);
  const shiftsOn = g.settings.shiftsEnabled !== false;
  const c1 = { enabled: true, radii: [3, 6, 10], ...(g.settings.c1Auto || {}) };
  const setC1 = (pt: any) => set({ c1Auto: { ...c1, ...pt } });
  const setRad = (i: number, v: number) => { const r = [...c1.radii]; r[i] = Math.max(1, Math.min(50, v || 1)); setC1({ radii: r }); };
  return (<>
    <Card icon="flame" title="C1 auto allocation" sub="When a Category 1 incident first lands on the unallocated stack, the system sends the nearest suitable resource for you. Nothing else is ever sent automatically.">
      <Toggle label="Enable C1 auto allocation" hint="Searches in widening rings. Picks the nearest resource by road time at the first ring that has one. If none is found you get an alert and the incident stays unallocated." on={c1.enabled} onChange={(x: boolean) => setC1({ enabled: x })} />
      <Field label="Search rings (miles)" hint="Tried in order: first, then second, then third."><span className="row" style={{ gap: 8 }}>{[0, 1, 2].map((i) => <input key={i} type="number" min={1} max={50} className="numin" style={{ width: 70 }} value={c1.radii[i] ?? ''} onChange={(e) => setRad(i, +e.target.value)} />)}</span></Field>
      <p className="muted small" style={{ margin: '6px 0 0' }}>Sends one vehicle only, and only these types: ECFR, SRV, DCA, PPSRV, CCSRV and OTL. Eligible statuses: Available, Clear, To Post, At Post and OOS Available. A Category 1 raised from a lower category is also covered, once.</p>
    </Card>
    <Card icon="clock" title="Resource shifts" sub="Crews work 12 hour shifts and sign off at the end. Switch this off to keep every resource on duty all the time.">
      <Toggle label="Enable resource shifts" hint="When on, you can extend a crew's shift, end it early or start a new one from the resource's Change Status window. Crews that are off duty stay off until their next shift unless you start one." on={shiftsOn} onChange={(x: boolean) => set({ shiftsEnabled: x })} />
    </Card>
    <Card icon="truck" title="Manual resource assignment controls" sub="Every allocation is made by you, apart from the first vehicle sent to a new Category 1 incident (see C1 auto allocation above).">
      <Toggle label="Ask me to confirm before allocating" hint="Shows the confirmation window with the estimated arrival time." on={d.confirmAllocate} onChange={(x: boolean) => setD({ confirmAllocate: x })} />
    </Card>
    <Card icon="users" title="Multiple resource assignment" sub="Send as many vehicles as an incident needs.">
      <p className="sub" style={{ margin: 0 }}>Allocate one vehicle at a time from the incident window, the Resources list or by dragging a vehicle on the map onto an incident. Repeat for each extra vehicle. The incident shows how many resources it needs.</p>
    </Card>
    <Card icon="pulse" title="Resource reassignment" sub="Moving a vehicle that is already busy.">
      <p className="sub" style={{ margin: 0 }}>Reassigning a busy vehicle always asks you for a stand-down reason first, and a vehicle that is transporting a patient cannot be redirected. Vehicles on a lower priority call are offered as reallocatable.</p>
    </Card>
    <Card icon="search" title="Resource selection filters" sub="Which resources the incident window lists.">
      <Toggle label="Show resources that can be reallocated" hint="Busy on a lower priority call." on={d.showReallocatable} onChange={(x: boolean) => setD({ showReallocatable: x })} />
      <Toggle label="Show resources that need a dispatcher override" hint="Committed to equal or higher priority work." on={d.showOverride} onChange={(x: boolean) => setD({ showOverride: x })} />
    </Card>
    <Card icon="map" title="Transport requests" sub="When a crew asks to take a patient to hospital.">
      <p className="sub" style={{ margin: 0 }}>The transport decision appears on the incident. You choose Transport to Hospital or Discharge on Scene, then pick and confirm the hospital. A pre-alert earns credits and sending a patient to the wrong destination costs credits and adds handover time.</p>
    </Card>
    <Card icon="siren" title="Crew emergency display" sub="Crew emergencies always show a pinned banner and sound until acknowledged.">
      <Toggle label="Flash the crew emergency row and marker" hint="Turn off for a solid highlight." on={d.crewFlash} onChange={(x: boolean) => setD({ crewFlash: x })} />
    </Card>
    <Card icon="stacks" title="Outstanding incident sorting" sub="The order outstanding incidents are listed in.">
      <Field label="Sort by"><Select value={v.sort} onChange={(x: string) => set({ stacksView: { ...v, sort: x } })} options={[['cat', 'Category, then oldest'], ['oldest', 'Oldest first'], ['newest', 'Newest first'], ['elapsed', 'Longest running'], ['location', 'Location A–Z']]} /></Field>
    </Card>
    <Card icon="settings" title="Allocating vehicles and vehicle behaviour" sub="Turn-out delay, meal breaks and auto-return are on the CAD Preferences page.">
      <a className="btn" href="#/settings/cad">Open CAD Preferences</a>
    </Card>
  </>);
}

export function ResourcePrefs({ g }: any) {
  const rv = { sort: 'status', group: 'none', typeLabel: 'full', hideOffDuty: false, ...(g.settings.resView || {}) };
  const setR = (p: any) => set({ resView: { ...rv, ...p } });
  const owned = (c: string) => g.resources.filter((r: any) => r.type === c).length;
  const FREEST = ['AVAILABLE', 'CLEAR', 'AT POST', 'TO POST'];
  return (<>
    <Card icon="car" title="Resource types and vehicle types" sub="Only the vehicle types this game supports.">
      <table className="tbl" style={{ width: '100%' }}><thead><tr><th>Type</th><th>Code</th><th>Crew</th><th>Callsign format</th><th>Can be based at</th><th>You have</th></tr></thead><tbody>
        {CAT.vehicles.filter((v: any) => (v.service || 'ambulance') === 'ambulance' || g.stations.some((x: any) => x.service === v.service)).map((v: any) => <tr key={v.code}><td><span className="row" style={{ gap: 8 }}><Tile meta={VEH[v.code]} size={26} /><b>{v.name}</b></span></td><td className="mono">{v.code}</td><td>{v.crew}</td>
          <td className="mono">{v.prefix ? v.prefix + '###' : '###'}</td><td>{v.at.map((a: string) => bname(a)).join(', ')}</td><td>{owned(v.code)}</td></tr>)}</tbody></table>
    </Card>
    <Card icon="doc" title="Resource identifiers and callsign formats" sub="Each vehicle gets a three-digit number. Some types add a letter prefix so you can tell them apart in a list.">
      <div className="legend">{g.resources.map((x: any) => <span key={x.callsign}><b className="mono">{x.callsign}</b><span className="muted">{x.type}</span></span>)}</div>
      <p className="sub">You can rename any vehicle in the Shop. Renaming asks you to confirm.</p>
    </Card>
    <Card icon="shield" title="Resource capabilities" sub="What each type can do in this game.">
      {CAT.vehicles.filter((v: any) => (v.service || 'ambulance') === 'ambulance').map((v: any) => <div className="formrow" key={v.code}><span><b>{v.code}</b> <span className="muted">{v.name}</span></span><span className="row" style={{ gap: 6 }}>
        <Badge tone={v.code === 'DCA' ? 'green' : 'slate'}>{v.code === 'DCA' ? 'Conveys patients' : 'Does not convey'}</Badge><Badge tone="blue">{v.crew === 2 ? 'Double crewed' : 'Single crewed'}</Badge></span></div>)}
    </Card>
    <Card icon="ok" title="Availability definitions" sub="These statuses count as available for tasking and for the Eligible Now list.">
      <div className="legend">{FREEST.map((x) => { const c = (STATUS_KEY.find(([n]: any) => String(n).toUpperCase() === x) || [x, '#999'])[1]; return <span key={x}><em style={{ background: c as string }} />{statusLabel(x)}</span>; })}</div>
    </Card>
    <Card icon="stacks" title="Resource grouping, default details and display labels" sub="How the Resources list is arranged.">
      <Field label="Group the list by"><Select value={rv.group} onChange={(v: string) => setR({ group: v })} options={[['none', 'No grouping'], ['status', 'Status'], ['type', 'Vehicle type'], ['station', 'Base station']]} /></Field>
      <Field label="Default sort"><Select value={rv.sort} onChange={(v: string) => setR({ sort: v })} options={[['status', 'Status, then callsign'], ['callsign', 'Callsign'], ['type', 'Vehicle type']]} /></Field>
      <Field label="Type display label"><Seg value={rv.typeLabel} onChange={(v: string) => setR({ typeLabel: v })} options={[['full', 'Full name'], ['code', 'Short code']]} /></Field>
      <Toggle label="Hide resources that are off duty" hint="End of Shift resources are removed from the list until their relief signs on." on={rv.hideOffDuty} onChange={(v: boolean) => setR({ hideOffDuty: v })} />
      <p className="sub">Which columns show, and how wide they are, is set with the Columns button on the Resources page.</p>
    </Card>
  </>);
}

export function BuildingsMgmt({ g }: any) {
  const icons = g.settings.buildingIcons || {}, typeIcons = g.settings.buildingTypeIcons || {};
  const ICONS = ICON_LIBRARY;
  const posts = g.stations.filter((s: any) => POST_CODES.includes(s.code)).length;
  return (<>
    <div className="kpis">
      <div className="kpi"><Tile meta={{ icon: 'building', tone: 'blue' }} /><div><b>{g.stations.length}</b><small>Ambulance buildings</small></div></div>
      <div className="kpi"><Tile meta={{ icon: 'hospital', tone: 'red' }} /><div><b>{(g.hospitals || []).length}</b><small>Hospitals</small></div></div>
      <div className="kpi"><Tile meta={{ icon: 'pin', tone: 'teal' }} /><div><b>{posts}</b><small>Standby posts</small></div></div>
      <div className="kpi"><Tile meta={{ icon: 'truck', tone: 'green' }} /><div><b>{g.resources.length}</b><small>Vehicles</small></div></div>
    </div>
    <Card icon="star" title="Icon library" sub="Choose the icon used for each type of building. It shows on the map and on the Buildings, Hospitals and Shop pages. A building can still have its own icon below, which wins over its type.">
      {BUILDING_TYPES.filter(([code]) => { const b: any = CAT.buildings.find((x: any) => x.code === code); return !b || (b.service || 'ambulance') === 'ambulance' || g.stations.some((x: any) => x.service === b.service); }).map(([code, name]) => { const std = code === 'HOSPITAL' ? 'hospital' : BLD[code]?.icon; const cur = typeIcons[code] || '';
        return <div className="formrow" key={code} style={{ alignItems: 'center' }}>
          <span style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 260 }}><Tile meta={{ icon: cur || std, tone: BLD[code]?.tone || 'red' }} size={30} /><b>{name}</b></span>
          <div className="iconpick">{ICONS.map((i) => <button key={i} className={cur === i ? 'on' : ''} aria-label={i} title={i} onClick={() => set({ buildingTypeIcons: { ...typeIcons, [code]: i } })}><Icon n={i} size={15} /></button>)}
            {cur && <button title="Use the standard icon" onClick={() => { const n = { ...typeIcons }; delete n[code]; set({ buildingTypeIcons: n }); }}><Icon n="x" size={13} /></button>}</div>
        </div>; })}
    </Card>
    <Card icon="building" title="Building registration" sub="Every ambulance building you own, with its identifier, type and map icon. Build, upgrade and rename in the Shop.">
      {!g.stations.length && <p className="empty">No buildings yet.</p>}
      {!!g.stations.length && <table className="tbl" style={{ width: '100%' }}><thead><tr><th>Icon</th><th>Identifier</th><th>Name</th><th>Building type</th><th>Choose icon</th></tr></thead><tbody>
        {g.stations.map((st: any) => <tr key={st.id}><td><Tile meta={bldMeta(g, st)} size={30} /></td><td className="mono">{String(st.id).toUpperCase()}</td><td><b>{st.name}</b></td>
          <td>{bname(st.code)}{POST_CODES.includes(st.code) && <> <Badge tone="teal">Standby post</Badge></>}</td>
          <td><div className="iconpick">{ICONS.map((i) => <button key={i} className={icons[st.id] === i ? 'on' : ''} aria-label={i} title={i} onClick={() => set({ buildingIcons: { ...icons, [st.id]: i } })}><Icon n={i} size={15} /></button>)}
            {icons[st.id] && <button title="Use the standard icon" onClick={() => { const n = { ...icons }; delete n[st.id]; set({ buildingIcons: n }); }}><Icon n="x" size={13} /></button>}</div></td></tr>)}</tbody></table>}
    </Card>
    <Card icon="hospital" title="Hospitals" sub="Hospitals are managed on their own screen.">
      {(g.hospitals || []).map((h: any) => <div className="formrow" key={h.id || h.name}><span><b>{h.name}</b> <span className="muted">{h.id ? String(h.id).toUpperCase() : ''}</span></span><span className="muted">{h.address || 'Address not available'}</span></div>)}
      {!(g.hospitals || []).length && <p className="empty">No hospitals yet.</p>}
      <p className="sub">See <a href="#/buildings">Buildings</a>, <a href="#/hospitals">Hospitals</a> or the <a href="#/shop/manage">Shop</a>.</p>
    </Card>
  </>);
}

export function MapExtra({ g }: any) {
  const s = g.settings, L = s.mapLayers || {}, md = s.mapDefault || {};
  const sl = (k: string, def = true) => L[k] ?? def;
  const tg = (k: string, v: boolean) => set({ mapLayers: { [k]: v } });
  return (<>
    <Card icon="map" title="Operating area and default map position" sub="Where the map opens, and how far in.">
      <Field label="Region name"><b>{g.region.name}</b></Field>
      <Field label="Region boundaries" hint="The playable area around the region centre."><span>{g.region.radiusKm} km radius around {g.region.center[0].toFixed(3)}, {g.region.center[1].toFixed(3)}</span></Field>
      <Field label="Default map position"><Seg value={md.lat != null ? 'custom' : 'region'} onChange={(v: string) => { if (v === 'region') set({ mapDefault: { zoom: md.zoom || null } }); else set({ mapDefault: { ...md, lat: g.region.center[0], lng: g.region.center[1] } }); }} options={[['region', 'Region centre'], ['custom', 'Custom']]} /></Field>
      {md.lat != null && <div className="num-row"><span>Latitude</span><input type="number" step="0.001" value={md.lat} onChange={(e) => set({ mapDefault: { ...md, lat: +e.target.value } })} /><span>Longitude</span><input type="number" step="0.001" value={md.lng} onChange={(e) => set({ mapDefault: { ...md, lng: +e.target.value } })} /></div>}
      <Field label="Default zoom" hint="Higher is closer. Leave on automatic for the region's own zoom."><Select value={md.zoom || ''} onChange={(v: string) => set({ mapDefault: { ...md, zoom: v ? +v : null } })} options={[['', 'Automatic'], ...[10, 11, 12, 13, 14, 15, 16].map((z) => [z, String(z)])]} /></Field>
      <p className="sub">Takes effect the next time the Map screen opens.</p>
    </Card>
    <Card icon="stacks" title="Map layers and markers" sub="What is drawn on the map. The same switches are on the map itself.">
      <Toggle label="Building markers: ambulance stations" on={sl('ambulance')} onChange={(v: boolean) => tg('ambulance', v)} />
      <Toggle label="Building markers: hospitals" on={sl('hospitals')} onChange={(v: boolean) => tg('hospitals', v)} />
      <Toggle label="Resource markers" on={sl('resources')} onChange={(v: boolean) => tg('resources', v)} />
      <Toggle label="Incident markers" on={sl('incidents')} onChange={(v: boolean) => tg('incidents', v)} />
      <Toggle label="Standby post markers" hint="Posts shown in the SSP coverage colours with the number at post." on={sl('sspPosts')} onChange={(v: boolean) => tg('sspPosts', v)} />
      <Toggle label="Road routes" on={sl('routes')} onChange={(v: boolean) => tg('routes', v)} />
      <Toggle label="Straight lines (as the crow flies)" on={sl('crow')} onChange={(v: boolean) => tg('crow', v)} />
    </Card>
    <Card icon="pin" title="Location naming, labels and display" sub="Road and locality names are drawn by the map tiles themselves. Incident locations are named from the address service.">
      <Toggle label="Dark map tiles" hint="Dims the map in dark colour themes." on={s.mapDarkTiles} onChange={(v: boolean) => set({ mapDarkTiles: v })} />
    </Card>
  </>);
}
