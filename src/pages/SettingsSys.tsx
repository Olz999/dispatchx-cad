import { useMemo, useState } from 'react';
import CAT from '../shared/catalog.json';
import BANK from '../shared/triage-bank.json';
import { act } from '../store';
import { Icon, Modal, toast, ask, STATUS_KEY } from '../ui';
import { Tile, Badge } from '../meta';
import { CAT_COLOURS, catName } from '../themes';
import { COVER, POST_CODES } from '../sspCalc';
import { mergedGroups, baseGroup, groupName } from '../catalogue';
import { bname } from './Shop';
import { set, Toggle, Seg, Field, Card, Select, Confirm, download, pickFile } from './sx';

const LV = [1, 2, 3, 4, 5];
const NumInput = ({ v, onChange, max = 20 }: any) => <input className="numin" type="number" min={0} max={max} value={v} onChange={(e) => onChange(Math.max(0, Math.min(max, Number(e.target.value) || 0)))} />;

export function SspSettings({ g }: any) {
  const ssp = g.ssp, allPosts = g.stations.filter((s: any) => POST_CODES.includes(s.code));
  const off: string[] = ssp.disabled || [];
  const [planSel, setPlanSel] = useState(''); const [newName, setNewName] = useState(''); const [del, setDel] = useState(false);
  const [lv, setLv] = useState<any>({ ...ssp.levels }); const [ds, setDs] = useState<any>({ ...ssp.descs }); const [th, setTh] = useState<number[]>([...ssp.thresholds]);
  const plan = ssp.plans.find((p: any) => p.id === planSel);
  const inPlan = (pid: string) => !plan || !Array.isArray(plan.posts) || plan.posts.includes(pid);
  const cell = (p: any, l: number) => (plan ? plan.targets?.[p.id]?.[l] : ssp.targets?.[p.id]?.[l]) ?? ((CAT.ssp.defaults as any)[p.code] || [0, 0, 0, 0, 0])[l - 1] ?? 0;
  const err = (r: any) => { if (!r?.ok) toast('error', r?.error || 'Could not save.'); return r; };
  const saveTarget = (pid: string, l: number, v: number) => act(plan ? { type: 'SSP_CONFIG', plan: { id: plan.id, name: plan.name, targets: { [pid]: { [l]: v } } } } : { type: 'SSP_CONFIG', targets: { [pid]: { [l]: v } } }).then(err);
  const planPosts = (): string[] => (Array.isArray(plan.posts) ? plan.posts : allPosts.map((p: any) => p.id));
  return (<>
    <Card icon="pin" title="Standby posts" sub="Only Ambulance Community Response Posts, Ambulance Stations and Make Ready Centres can be posts. Turn a building off to take it out of the SSP.">
      {!allPosts.length && <p className="empty">No eligible buildings yet. Build one in the Shop.</p>}
      {!!allPosts.length && <table className="tbl" style={{ width: '100%' }}><thead><tr><th>Post ID</th><th>Name</th><th>Building</th><th>Location</th><th>Standby post</th></tr></thead><tbody>
        {allPosts.map((p: any) => <tr key={p.id}><td className="mono">{p.id.toUpperCase()}</td><td><b>{p.name}</b></td><td>{bname(p.code)}</td><td className="mono muted">{p.lat.toFixed(4)}, {p.lng.toFixed(4)}</td>
          <td><input type="checkbox" aria-label={`${p.name} is a standby post`} checked={!off.includes(p.id)} onChange={(e) => act({ type: 'SSP_CONFIG', disabled: e.target.checked ? off.filter((x) => x !== p.id) : [...off, p.id] }).then(err)} /></td></tr>)}</tbody></table>}
      <p className="sub">Names are changed in the Shop (Manage). Post locations are fixed where you built the building.</p>
    </Card>
    <Card icon="gauge" title="Demand levels" sub="Demand is worked out automatically from the number of incidents waiting for a vehicle. It cannot be set by hand. Each level starts when the unallocated count reaches its number.">
      <table className="tbl" style={{ width: '100%' }}><thead><tr><th>Level</th><th>Name</th><th>Description</th><th>Starts at (unallocated)</th><th>Colour</th></tr></thead><tbody>
        {LV.map((l) => <tr key={l}><td className="mono">{l}</td>
          <td><input value={lv[l]} maxLength={20} onChange={(e) => setLv({ ...lv, [l]: e.target.value })} onBlur={() => act({ type: 'SSP_CONFIG', levels: lv })} /></td>
          <td><input style={{ width: '100%' }} value={ds[l]} maxLength={80} onChange={(e) => setDs({ ...ds, [l]: e.target.value })} onBlur={() => act({ type: 'SSP_CONFIG', descs: ds })} /></td>
          <td>{l === 1 ? <b>0</b> : <NumInput v={th[l - 1]} max={99} onChange={(v: number) => { const t = [...th]; t[l - 1] = v; setTh(t); }} />}</td>
          <td><input type="color" aria-label={`Colour for level ${l}`} value={ssp.colours?.[l] || '#0284c7'} onChange={(e) => act({ type: 'SSP_CONFIG', colours: { [l]: e.target.value } })} /></td></tr>)}</tbody></table>
      <div className="row" style={{ marginTop: 8 }}><button className="btn small" disabled={th.join() === ssp.thresholds.join()} onClick={async () => { const r = await act({ type: 'SSP_CONFIG', thresholds: th }); if (!r?.ok) { toast('error', r?.error || 'Could not save.'); setTh([...ssp.thresholds]); } else toast('ok', 'Demand thresholds saved.'); }}>Save thresholds</button><span className="muted small">Current level: <b>{ssp.levels[ssp.demand]}</b></span></div>
    </Card>
    <Card icon="list" title="Cover plans" sub="A cover plan lists the posts you want covered and how many resources each should have at each demand level. Choosing a plan on the SSP screen moves nothing.">
      <div className="row" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
        <Select value={planSel} onChange={setPlanSel} options={[['', 'Post defaults (no plan)'], ...ssp.plans.map((p: any) => [p.id, p.name])]} />
        <input className="search" style={{ marginBottom: 0, width: 200 }} placeholder="New cover plan name…" value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} />
        <button className="btn" disabled={!newName.trim()} onClick={async () => { const r = await act({ type: 'SSP_CONFIG', plan: { name: newName, posts: allPosts.map((p: any) => p.id), levels: [], targets: Object.fromEntries(allPosts.map((p: any) => [p.id, Object.fromEntries(LV.map((l) => [l, cell(p, l)]))])) } }); if (r?.ok) { setPlanSel(r.id); setNewName(''); toast('ok', 'Cover plan created.'); } else err(r); }}><Icon n="plus" size={14} /> Create cover plan</button>
        {plan && <><input aria-label="Plan name" defaultValue={plan.name} key={plan.id} maxLength={40} onBlur={(e) => { if (e.target.value.trim() && e.target.value !== plan.name) act({ type: 'SSP_CONFIG', plan: { id: plan.id, name: e.target.value } }).then(err); }} />
          <button className="btn danger" onClick={() => setDel(true)}><Icon n="trash" size={14} /> Delete</button></>}
      </div>
      {plan && <div className="formrow"><span><b>Associate with demand levels</b><span className="sub" style={{ display: 'block', margin: 0 }}>Shown beside the plan name on the SSP screen. Nothing is selected for you.</span></span>
        <span className="row" style={{ gap: 10 }}>{LV.map((l) => <label className="check" key={l}><input type="checkbox" checked={(plan.levels || []).includes(l)} onChange={(e) => act({ type: 'SSP_CONFIG', plan: { id: plan.id, name: plan.name, levels: e.target.checked ? [...(plan.levels || []), l] : (plan.levels || []).filter((x: number) => x !== l) } }).then(err)} />{ssp.levels[l]}</label>)}</span></div>}
      {!allPosts.length ? <p className="empty">No standby posts yet.</p> : <table className="tbl" style={{ width: '100%' }}><thead><tr>{plan && <th>In plan</th>}<th>Post</th>{LV.map((l) => <th key={l}>{ssp.levels[l]}</th>)}</tr></thead><tbody>
        {allPosts.map((p: any) => <tr key={p.id} style={{ opacity: inPlan(p.id) ? 1 : .5 }}>
          {plan && <td><input type="checkbox" aria-label={`${p.name} in this plan`} checked={inPlan(p.id)} onChange={(e) => { const cur = planPosts(); act({ type: 'SSP_CONFIG', plan: { id: plan.id, name: plan.name, posts: e.target.checked ? [...cur, p.id] : cur.filter((x) => x !== p.id) } }).then(err); }} /></td>}
          <td><b>{p.name}</b><div className="muted small">{bname(p.code)}</div></td>{LV.map((l) => <td key={l}><NumInput v={cell(p, l)} onChange={(v: number) => saveTarget(p.id, l, v)} /></td>)}</tr>)}</tbody></table>}
      <p className="sub">{plan ? `Editing "${plan.name}". Posts not in the plan have no target.` : 'Editing the default target for each post. A selected cover plan overrides these.'}</p>
    </Card>
    <Card icon="ok" title="Coverage display" sub="The SSP screen colours each post by what is recorded at it. A text label is always shown too.">
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>{(['red', 'yellow', 'green'] as const).map((k) => <span key={k} className="cover-chip" style={{ background: COVER[k].bg, color: COVER[k].fg, padding: '8px 16px' }}><Icon n={COVER[k].icon} size={13} />{k === 'red' ? 'Pastel Red · Uncovered' : k === 'yellow' ? 'Pastel Yellow · En Route' : 'Pastel Green · Covered'}</span>)}</div>
      <p className="sub">Every SSP action stays manual. Demand follows the unallocated count; plan selection and resource movements are always started by the dispatcher.</p>
    </Card>
    {del && plan && <Confirm danger title="Delete cover plan?" sub={plan.name} body="No resources are moved. Posts go back to their default targets." action="Delete plan" onClose={() => setDel(false)} onDone={async () => { await act({ type: 'SSP_PLAN_DELETE', id: plan.id }); setPlanSel(''); setDel(false); }} />}
  </>);
}

// ---------------- Nature of Call catalogue ----------------
function NocEditor({ g, entry, onClose }: any) {
  const isNew = !entry;
  const groups = mergedGroups(g.catalogue);
  const [f, setF] = useState<any>(entry ? { label: entry.label, code: entry.code, desc: entry.desc || '', cat: entry.cat, terms: (entry.terms || []).join(', '), alt: (entry.alt || []).join(', '), grp: entry.grp || '', enabled: entry.enabled !== false } : { label: '', code: 'C' + String(100 + (g.catalogue?.custom?.length || 0) + 1), desc: '', cat: 3, terms: '', alt: '', grp: '', enabled: true, baseId: groups[0]?.id });
  const [busy, setBusy] = useState(false);
  const ch = (p: any) => setF({ ...f, ...p });
  const names = Array.from(new Set(groups.map(groupName))).sort();
  const save = async () => {
    setBusy(true);
    const r = await act({ type: 'CAT_SAVE', id: entry?.id, entry: { ...f, baseId: f.baseId } }); setBusy(false);
    if (r?.ok) { toast('ok', isNew ? 'Nature of call created.' : 'Nature of call saved.'); onClose(); } else toast('error', r?.error || 'Could not save.');
  };
  const baseOf = isNew ? baseGroup(f.baseId) : baseGroup(entry.baseId || entry.id);
  return (
    <Modal wide title={isNew ? 'Create nature of call' : `Edit ${entry.code}`} icon="edit" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || !f.label.trim()} onClick={save}>{isNew ? 'Create' : 'Save changes'}</button></>}>
      <div className="noc-form">
        <label className="fl">Name<input autoFocus value={f.label} maxLength={60} onChange={(e) => ch({ label: e.target.value })} /></label>
        <label className="fl">Identifier<input value={f.code} maxLength={12} onChange={(e) => ch({ code: e.target.value.toUpperCase() })} /></label>
        <label className="fl" style={{ gridColumn: '1 / -1' }}>Description<input value={f.desc} maxLength={200} onChange={(e) => ch({ desc: e.target.value })} /></label>
        <label className="fl">Default category<select value={f.cat} onChange={(e) => ch({ cat: +e.target.value })}>{[1, 2, 3, 4, 5, 6].map((c) => <option key={c} value={c}>{catName(c)}</option>)}</select></label>
        <label className="fl">Grouping<input list="noc-groups" value={f.grp} placeholder={entry ? groupName(entry) : 'e.g. Breathing'} onChange={(e) => ch({ grp: e.target.value })} /><datalist id="noc-groups">{names.map((n) => <option key={n} value={n as string} />)}</datalist></label>
        <label className="fl">Search terms <small className="muted">separate with commas</small><input value={f.terms} onChange={(e) => ch({ terms: e.target.value })} /></label>
        <label className="fl">Alternative names <small className="muted">separate with commas</small><input value={f.alt} onChange={(e) => ch({ alt: e.target.value })} /></label>
        {isNew && <label className="fl" style={{ gridColumn: '1 / -1' }}>Based on
          <select value={f.baseId} onChange={(e) => ch({ baseId: e.target.value })}>{groups.filter((x) => !x.custom).map((x) => <option key={x.id} value={x.id}>{x.code} · {x.label}</option>)}</select>
          <small className="muted">A new nature of call uses the triage questions and caller behaviour of the one it is based on.</small></label>}
        {!isNew && baseOf && <p className="sub" style={{ gridColumn: '1 / -1', margin: 0 }}>Triage questions: {baseOf.questions?.length || 0}, taken from {entry.custom ? `${baseOf.code} ${baseOf.label}` : 'the built-in entry'}.</p>}
        <label className="check" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={f.enabled} onChange={(e) => ch({ enabled: e.target.checked })} /> Enabled: callers can present with this nature of call</label>
      </div>
    </Modal>);
}

export function Catalogue({ g }: any) {
  const cat = g.catalogue || { edits: {}, custom: [], removed: [] };
  const groups = useMemo(() => mergedGroups(cat), [JSON.stringify(cat)]);
  const [q, setQ] = useState(''), [cf, setCf] = useState('all'), [gf, setGf] = useState('all'), [st, setSt] = useState('all'), [open, setOpen] = useState('');
  const [edit, setEdit] = useState<any>(null), [del, setDel] = useState<any>(null), [restore, setRestore] = useState(false);
  const names = Array.from(new Set(groups.map(groupName))).sort() as string[];
  const shown = groups.filter((x) => (cf === 'all' || String(x.cat) === cf) && (gf === 'all' || groupName(x) === gf) && (st === 'all' || (st === 'on') === (x.enabled !== false)) &&
    [x.label, x.code, x.desc, ...(x.terms || []), ...(x.alt || [])].join(' ').toLowerCase().includes(q.toLowerCase()));
  const removed = (BANK as any).groups.filter((b: any) => (cat.removed || []).includes(b.id));
  const res = (r: any, ok?: string) => { if (!r?.ok) toast('error', r?.error || 'That did not work.'); else if (ok) toast('ok', ok); };
  return (<>
    <Card icon="list" title="Catalogue" sub={`${groups.length} natures of call, ${groups.filter((x) => x.enabled !== false).length} enabled, ${(cat.custom || []).length} created by you. Changes apply to new calls straight away.`}
      right={<div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button className="btn primary small" onClick={() => setEdit('new')}><Icon n="plus" size={13} /> Create NOC</button>
        <button className="btn small" onClick={() => pickFile('.json,application/json', async (text) => { try { res(await act({ type: 'CAT_IMPORT', data: JSON.parse(text) }), 'Catalogue imported.'); } catch { toast('error', 'That file is not a catalogue export.'); } })}>Import catalogue…</button>
        <button className="btn small" onClick={() => { download('DispatchX CAD NOC catalogue.json', JSON.stringify({ format: 'dispatchx-cad-noc', version: 1, edits: cat.edits, custom: cat.custom, removed: cat.removed }, null, 1)); toast('ok', 'Catalogue exported.'); }}>Export catalogue</button>
        <button className="btn small danger" onClick={() => setRestore(true)}>Restore default catalogue…</button></div>}>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <input className="search" style={{ marginBottom: 0, width: 280 }} placeholder="Search name, identifier, terms…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cf} onChange={(e) => setCf(e.target.value)}><option value="all">All categories</option>{[1, 2, 3, 4, 5, 6].map((c) => <option key={c} value={c}>{catName(c)}</option>)}</select>
        <select value={gf} onChange={(e) => setGf(e.target.value)}><option value="all">All groups</option>{names.map((n) => <option key={n}>{n}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)}><option value="all">Enabled and disabled</option><option value="on">Enabled only</option><option value="off">Disabled only</option></select>
        <span className="muted small">{shown.length} shown</span></div>
    </Card>
    <div className="card" style={{ padding: 0 }}>
      {shown.map((x) => (<div key={x.id} className="cat-row" style={{ opacity: x.enabled === false ? .55 : 1 }}>
        <div className="cat-head" style={{ cursor: 'default' }}>
          <button className="iconbtn" aria-label="Show details" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? '' : x.id)}><Icon n={open === x.id ? 'up' : 'down'} size={14} /></button>
          <span className="mono muted" style={{ width: 62 }}>{x.code}</span><b style={{ flex: 1, textAlign: 'left' }}>{x.label}{x.custom && <> <Badge tone="purple">Custom</Badge></>}</b>
          <span className="muted small" style={{ width: 130 }}>{groupName(x)}</span>
          <span className="cat-chip" style={{ background: (CAT_COLOURS as any)[x.cat] || '#64748b' }}>{catName(x.cat)}</span>
          <label className="check" title="Enabled"><input type="checkbox" checked={x.enabled !== false} onChange={(e) => act({ type: 'CAT_TOGGLE', id: x.id, enabled: e.target.checked }).then((r: any) => res(r))} aria-label={`${x.label} enabled`} />On</label>
          <button className="btn small" onClick={() => setEdit(x)}><Icon n="edit" size={13} /> Edit</button>
          <button className="btn small danger" aria-label={`Delete ${x.label}`} onClick={() => setDel(x)}><Icon n="trash" size={13} /></button></div>
        {open === x.id && <div className="cat-body"><p className="sub" style={{ marginTop: 0 }}>{x.desc || 'No description.'}</p>
          {!!(x.alt || []).length && <p className="small"><b>Also called:</b> {x.alt.join(', ')}</p>}{!!(x.terms || []).length && <p className="small"><b>Search terms:</b> {x.terms.join(', ')}</p>}
          <ol>{(x.questions || []).map((qq: any) => <li key={qq.id}>{qq.ask}</li>)}</ol></div>}
      </div>))}
      {!shown.length && <p className="empty">Nothing matches.</p>}
    </div>
    {!!removed.length && <Card icon="trash" title="Removed built-in entries" sub="These are hidden from the catalogue. Restore any of them here.">
      {removed.map((b: any) => <div className="formrow" key={b.id}><span><span className="mono muted">{b.code}</span> <b>{b.label}</b></span><button className="btn small" onClick={() => act({ type: 'CAT_RESTORE_ONE', id: b.id }).then((r: any) => res(r, 'Entry restored.'))}>Restore</button></div>)}</Card>}
    {edit && <NocEditor g={g} entry={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    {del && <Confirm danger title="Delete nature of call?" sub={`${del.code} · ${del.label}`} body={del.custom ? 'This entry is removed.' : 'This built-in entry is hidden from the catalogue. You can restore it later.'} action="Delete" onClose={() => setDel(null)} onDone={async () => { res(await act({ type: 'CAT_DELETE', id: del.id }), 'Nature of call deleted.'); setDel(null); }} />}
    {restore && <Confirm danger title="Restore the default catalogue?" body="Your edits, removed entries and custom entries are discarded." action="Restore defaults" onClose={() => setRestore(false)} onDone={async () => { res(await act({ type: 'CAT_RESTORE' }), 'Default catalogue restored.'); setRestore(false); }} />}
  </>);
}

const STATUS_INFO: Record<string, [string, string, string]> = {
  'AVAILABLE': ['Ready for tasking.', 'Yes', 'Yes'], 'CLEAR': ['Just cleared. Choose to stay or go to post.', 'Yes', 'Yes'],
  'AT POST': ['Waiting at a post or station.', 'Yes', 'Yes'], 'TO POST': ['Driving to a post or station. Can be diverted.', 'Yes', 'Yes (change or cancel)'],
  'ALLOCATED': ['Assigned to an incident, not yet moving.', 'No', 'No'], 'MOBILE': ['Travelling to an incident.', 'No', 'No'],
  'AT SCENE': ['At the incident.', 'No', 'No'], 'TRANSPORTING': ['Conveying a patient.', 'No', 'No'], 'AT HOSPITAL': ['At hospital, until clear.', 'No', 'Only once clear'],
  'HANDOVER': ['Handing over at hospital.', 'No', 'No'], 'AT CUSTODY': ['At a Custody Suite, until booked in.', 'No', 'No'], 'BOOKING IN': ['Booking a prisoner in.', 'No', 'No'], 'MEAL BREAK': ['On a meal break.', 'No', 'No'],
  'OOS AVAILABLE': ['Out of service but could be recalled.', 'Emergencies only', 'No'], 'OOS UNAVAILABLE': ['Out of service (servicing, off road).', 'No', 'No'],
  'END OF SHIFT': ['Crew off duty.', 'No', 'No'], 'CREW EMERGENCY': ['Crew has raised an emergency.', 'No', 'No'],
};
export function Statuses() {
  return (<Card icon="truck" title="Operational statuses" sub="The status colours are shared by the Resources list, the incident windows and the map.">
    <table className="tbl" style={{ width: '100%' }}><thead><tr><th>Status</th><th>Meaning</th><th>Can be allocated</th><th>Standby (SSP) eligible</th></tr></thead><tbody>
      {STATUS_KEY.map(([n, c]: any) => { const i = STATUS_INFO[String(n).toUpperCase()]; return (
        <tr key={n}><td><span className="status-pill" style={{ background: c, color: '#111' }}>{n}</span></td><td>{i ? i[0] : 'Allocated to an incident; colour follows its category.'}</td><td>{i ? i[1] : 'No'}</td><td>{i ? i[2] : 'No'}</td></tr>); })}
    </tbody></table></Card>);
}
