import { useState } from 'react';
import CAT from '../shared/catalog.json';
import { act, simNow, mmss, useTicker, TZ } from '../store';
import { Icon, Modal, toast, statusLabel, statusText } from '../ui';
import { ResizeTable, ColumnPicker } from '../ResizeTable';
import { StatusModal } from '../StatusModal';
import { Badge, Tile, BLD, VEH, statusTone } from '../meta';
import { COVER, sspPosts, isEligible, targetFor } from '../sspCalc';
import { bname, vname } from './Shop';

const POST_COLS = [
  { key: 'name', label: 'Post', width: 240 }, { key: 'type', label: 'Building type', width: 230 }, { key: 'cover', label: 'Coverage', width: 190 },
  { key: 'at', label: 'At post', width: 90, min: 60 }, { key: 'en', label: 'En route', width: 100, min: 60 }, { key: 'target', label: 'Target cover', width: 120, min: 70 }, { key: 'act', label: '', width: 130, min: 90 },
];
const MOVE_COLS = [
  { key: 'cs', label: 'Callsign', width: 110 }, { key: 'loc', label: 'Current location', width: 240 }, { key: 'post', label: 'Assigned post', width: 240 },
  { key: 'st', label: 'Movement status', width: 170 }, { key: 'eta', label: 'ETA', width: 90, min: 60 }, { key: 'act', label: '', width: 220, min: 120 },
];

export const CoverChip = ({ c, incoming = 0 }: { c: 'red' | 'yellow' | 'green'; incoming?: number }) => (
  <span className="cover-chip" style={{ background: COVER[c].bg, color: COVER[c].fg }}><Icon n={COVER[c].icon} size={12} />{COVER[c].label}{c === 'green' && incoming > 0 ? ` · +${incoming} incoming` : ''}</span>
);

/** Choose a resource and a post, then confirm. Nothing moves until the dispatcher confirms. */
function AssignModal({ g, posts, cs0, post0, onClose }: any) {
  const now = simNow(g);
  const [cs, setCs] = useState(cs0 || '');
  const [pid, setPid] = useState(post0 || '');
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const elig = g.resources.filter((r: any) => (r.service || 'ambulance') === 'ambulance').filter(isEligible);
  const r = g.resources.find((x: any) => x.callsign === cs), p = posts.find((x: any) => x.id === pid);
  const outstanding = g.incidents.filter((i: any) => i.status === 'UNALLOCATED' && !i.pending).length;
  const re = !!(r && r.standbyPostId);
  const go = async () => {
    setBusy(true); const res = await act({ type: 'SSP_ASSIGN', callsign: cs, postId: pid }); setBusy(false);
    if (res?.ok) onClose(); else { toast('error', res?.error || 'Could not assign.'); setStep(1); }
  };
  return (
    <Modal wide title={re || (r && r.status === 'AT POST') ? 'Reassign Standby Post' : 'Assign to Standby Post'} icon="pin" onClose={onClose}
      sub={step === 1 ? 'Review outstanding incidents, choose an eligible resource and a post.' : 'Check the assignment and confirm.'}
      footer={step === 1 ? <><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!cs || !pid} onClick={() => setStep(2)}>Next: Review</button></>
        : <><button className="btn" disabled={busy} onClick={() => setStep(1)}>Back</button><button className="btn primary" disabled={busy} onClick={go}>Confirm assignment</button></>}>
      {step === 1 ? <>
        {outstanding > 0 && <div className="warnbox"><Icon n="warn" size={16} /><div><b>{outstanding} incident{outstanding > 1 ? 's' : ''} waiting for a vehicle.</b> Consider these before assigning standby cover.</div></div>}
        <div className="sub-h">Resource</div>
        <div className="hp-list" style={{ maxHeight: 200 }}>
          {elig.map((x: any) => (
            <button key={x.callsign} className={`hp-row ${cs === x.callsign ? 'on' : ''}`} onClick={() => setCs(x.callsign)}>
              <Tile meta={VEH[x.type] || VEH.DCA} size={34} />
              <div className="hp-main"><div className="hp-name"><b className="mono">{x.callsign}</b><Badge tone={statusTone(x.status)}>{statusLabel(statusText(x, now))}</Badge></div><div className="muted small">{vname(x.type)} · {x.locationText || x.station}</div></div>
            </button>))}
          {!elig.length && <p className="empty">No resources are eligible. Resources on an incident, at hospital, on a meal break, off duty or out of service cannot be given standby cover.</p>}
        </div>
        <div className="sub-h">Standby post</div>
        <div className="hp-list" style={{ maxHeight: 220 }}>
          {posts.map((x: any) => (
            <button key={x.id} className={`hp-row ${pid === x.id ? 'on' : ''}`} onClick={() => setPid(x.id)}>
              <Tile meta={BLD[x.code]} size={34} />
              <div className="hp-main"><div className="hp-name"><b>{x.name}</b><CoverChip c={x.cover} /></div><div className="muted small">{bname(x.code)} · target {x.target}</div></div>
              <div className="hp-side"><b>{x.at.length} at post</b><span className="muted small">{x.en.length} en route</span></div>
            </button>))}
        </div>
      </> : <div className="hp-confirm">
        <div className="kv"><span>Resource</span><b>{r?.callsign} · {vname(r?.type)}</b></div>
        <div className="kv"><span>Currently</span><b>{r && statusLabel(statusText(r, now))}{r?.locationText ? ` · ${r.locationText}` : ''}</b></div>
        <div className="kv"><span>Standby post</span><b>{p?.name}</b></div>
        <div className="kv"><span>Post coverage now</span><b><CoverChip c={p?.cover || 'red'} /></b></div>
        <p className="sub" style={{ margin: '8px 0 0' }}>The resource will drive to the post. The post shows yellow until it arrives, then green.</p>
      </div>}
    </Modal>
  );
}

function PostDetails({ g, id, onClose, onAssign, onRes }: any) {
  const p = sspPosts(g).find((x: any) => x.id === id); if (!p) return null;
  const now = simNow(g);
  return (
    <Modal wide title={p.name} icon="building" sub={bname(p.code)} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn primary" onClick={() => onAssign(p.id)}><Icon n="pin" size={14} /> Assign to Standby Post</button></>}>
      <div className="hp-confirm">
        <div className="kv"><span>Post ID</span><b className="mono">{p.id.toUpperCase()}</b></div>
        <div className="kv"><span>Coverage</span><b><CoverChip c={p.cover} incoming={p.en.length} /></b></div>
        <div className="kv"><span>At post / en route</span><b>{p.at.length} / {p.en.length}</b></div>
        <div className="kv"><span>Address</span><b>{p.address || 'Not available yet'}</b></div>
      </div>
      <div className="sub-h">Target cover by demand level</div>
      <div className="lvl-grid">{[1, 2, 3, 4, 5].map((l) => <div key={l} className={'lvl-cell ' + (l === p.level ? 'on' : '')}><small>{g.ssp.levels[l]}</small><b>{targetFor(g, p.id, l)}</b></div>)}</div>
      <div className="sub-h">At the post ({p.at.length})</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{p.at.map((r: any) => <button key={r.callsign} className="bdg t-green" style={{ cursor: 'pointer' }} onClick={() => onRes(r.callsign)}><Icon n="truck" size={11} />{r.callsign}</button>)}{!p.at.length && <span className="muted small">None.</span>}</div>
      <div className="sub-h">En route ({p.en.length})</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{p.en.map((r: any) => <button key={r.callsign} className="bdg t-amber" style={{ cursor: 'pointer' }} onClick={() => onRes(r.callsign)}><Icon n="clock" size={11} />{r.callsign}{r.etaAt > now ? ` · ${mmss((r.etaAt - now) / 1000)}` : ''}</button>)}{!p.en.length && <span className="muted small">None.</span>}</div>
    </Modal>
  );
}

function ResourceDetails({ g, cs, onClose, onAssign }: any) {
  const r = g.resources.find((x: any) => x.callsign === cs); if (!r) return null;
  const now = simNow(g), post = g.stations.find((x: any) => x.id === r.standbyPostId);
  const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' });
  return (
    <Modal title={`Resource ${r.callsign}`} icon="truck" sub={vname(r.type)} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Close</button>{isEligible(r) && <button className="btn primary" onClick={() => onAssign(r.callsign)}>{r.standbyPostId || r.status === 'AT POST' ? 'Reassign Standby Post' : 'Assign to Standby Post'}</button>}</>}>
      <div className="hp-confirm">
        <div className="kv"><span>Status</span><b><Badge tone={statusTone(r.status)}>{statusLabel(statusText(r, now))}</Badge></b></div>
        <div className="kv"><span>Location</span><b>{r.locationText || '–'}</b></div>
        <div className="kv"><span>Base</span><b>{r.station}</b></div>
        <div className="kv"><span>Standby post</span><b>{post ? post.name : 'None'}</b></div>
        <div className="kv"><span>Crew</span><b>{r.crew}</b></div>
        <div className="kv"><span>Shift</span><b>{r.status === 'END OF SHIFT' ? 'Off duty' : `${hhmm(r.shiftStart)} to ${hhmm(r.shiftEnd)}`}</b></div>
        {r.incidentId && <div className="kv"><span>Incident</span><b className="mono">{r.incidentId}</b></div>}
      </div>
      {!isEligible(r) && <p className="sub" style={{ marginTop: 8 }}>This resource cannot be given a standby assignment while it is {statusLabel(statusText(r, now)).toLowerCase()}.</p>}
    </Modal>
  );
}

export default function Ssp({ g }: { g: any }) {
  useTicker(1000);
  const now = simNow(g);
  const posts = sspPosts(g);
  const [cf, setCf] = useState('all');
  const [tf, setTf] = useState('all');
  const [assign, setAssign] = useState<any>(null);
  const [detail, setDetail] = useState('');
  const [res, setRes] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const showMoves = g.settings.sspShowMoves !== false;
  const ssp = g.ssp, level = ssp.demand;
  const shown = posts.filter((p: any) => (cf === 'all' || p.cover === cf) && (tf === 'all' || p.code === tf));
  const unalloc = g.incidents.filter((i: any) => i.status === 'UNALLOCATED' && !i.pending).length, open = g.incidents.filter((i: any) => i.status !== 'CLEARED').length;
  const avail = g.resources.filter((r: any) => (r.service || 'ambulance') === 'ambulance' && ['AVAILABLE', 'CLEAR', 'AT POST'].includes(r.status)).length;
  const atPosts = posts.reduce((a: number, p: any) => a + p.at.length, 0), enRoute = posts.reduce((a: number, p: any) => a + p.en.length, 0);
  const moves = g.resources.filter((r: any) => r.standbyPostId || (r.status === 'TO POST' && r.dest?.stationId));
  const types = Array.from(new Set(posts.map((p: any) => p.code))) as string[];
  const change = async (a: any, ok?: string) => { const r = await act(a); if (!r?.ok) toast('error', r?.error || 'That did not work.'); else if (ok) toast('ok', ok); };
  return (
    <div className="page wide">
      <div className="row between"><div><h1>System Status Plan</h1><p className="sub">Manual standby cover. Everything here is your decision: the screen records and displays cover, and never moves a resource by itself.</p></div>
        <div className="row" style={{ gap: 10 }}>
          <label className="small muted" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>Cover plan
            <select value={ssp.planId || ''} onChange={(e) => change({ type: 'SSP_PLAN', planId: e.target.value || null }, e.target.value ? 'Cover plan selected. No resources were moved.' : undefined)}>
              <option value="">Post defaults (no plan)</option>{ssp.plans.map((p: any) => <option key={p.id} value={p.id}>{p.name}{p.levels?.length ? ` (levels ${p.levels.join(', ')})` : ''}</option>)}</select></label>
        <button className="btn primary" disabled={!posts.length} onClick={() => setAssign({})}><Icon n="pin" size={15} /> Assign to Standby Post</button></div></div>

      {!posts.length ? <div className="card"><p className="empty">No standby posts. Build an Ambulance Community Response Post, Ambulance Station or Make Ready Centre in the Shop.</p></div> : <>
        <div>
          <div className="ssp-left">
            <div className="tools">
              {(['all', 'red', 'yellow', 'green'] as const).map((k) => <button key={k} className={'chipf ' + (cf === k ? 'on' : '')} onClick={() => setCf(k)}>{k === 'all' ? 'All coverage' : <><i className="cdot" style={{ background: COVER[k].bg, borderColor: COVER[k].fg }} />{COVER[k].label}</>}</button>)}
              <select value={tf} onChange={(e) => setTf(e.target.value)}><option value="all">All building types</option>{types.map((t) => <option key={t} value={t}>{bname(t)}</option>)}</select>
              <ColumnPicker id="ssp-posts" cols={POST_COLS} />
            </div>
            <div className="group"><h3><span>Standby posts</span><span className="count">{shown.length}</span></h3>
              <ResizeTable id="ssp-posts" cols={POST_COLS}><tbody>
                {shown.map((p: any) => (
                  <tr key={p.id} className="ssp-row" style={{ background: COVER[p.cover as 'red'].bg, color: COVER[p.cover as 'red'].fg }} onClick={() => setDetail(p.id)}>
                    <td title={p.name}><b>{p.name}</b></td><td>{bname(p.code)}</td>
                    <td><CoverChip c={p.cover} incoming={p.en.length} /></td><td className="mono">{p.at.length}</td><td className="mono">{p.en.length}</td>
                    <td className="mono">{p.target}{p.at.length < p.target ? <small> (short {p.target - p.at.length})</small> : null}</td>
                    <td><button className="btn small" onClick={(e) => { e.stopPropagation(); setAssign({ post0: p.id }); }}>Assign…</button></td>
                  </tr>))}
              </tbody></ResizeTable>
              {!shown.length && <p className="empty">No posts match the filters.</p>}
            </div>
          </div>
        </div>

        <div className="group" style={{ marginTop: 16 }}><h3><span>Resource movements</span><span className="count">{moves.length}</span><span style={{ flex: 1 }} />{showMoves && <ColumnPicker id="ssp-moves" cols={MOVE_COLS} />}<button className="btn small" aria-expanded={showMoves} onClick={() => act({ type: 'SETTINGS_SET', patch: { sspShowMoves: !showMoves } })}><Icon n={showMoves ? 'up' : 'down'} size={13} /> {showMoves ? 'Hide' : 'Show'} table</button></h3>
          {showMoves && <>
          <ResizeTable id="ssp-moves" cols={MOVE_COLS}><tbody>
            {moves.map((r: any) => { const post = g.stations.find((x: any) => x.id === (r.standbyPostId || r.dest?.stationId));
              return (
                <tr key={r.callsign} onDoubleClick={() => setRes(r.callsign)}>
                  <td className="mono"><b>{r.callsign}</b></td><td>{r.locationText || '–'}</td><td>{post?.name || '–'}{r.standbyPostId ? '' : <small className="muted"> (returning)</small>}</td>
                  <td><Badge tone={statusTone(r.status)}>{statusLabel(statusText(r, now))}</Badge></td>
                  <td className="mono">{r.status === 'TO POST' && r.etaAt > now ? mmss((r.etaAt - now) / 1000) : '–'}</td>
                  <td><span className="row" style={{ gap: 6 }}>
                    <button className="btn small" onClick={() => setRes(r.callsign)}>Details</button>
                    {isEligible(r) && <button className="btn small" onClick={() => setAssign({ cs0: r.callsign })}>Reassign</button>}
                    {r.standbyPostId && <button className="btn small danger" onClick={() => change({ type: 'SSP_CANCEL', callsign: r.callsign })}>Cancel</button>}</span></td>
                </tr>); })}
          </tbody></ResizeTable>
          {!moves.length && <p className="empty">No resources are travelling to posts. Use Assign to Standby Post when you want to move one.</p>}
          </>}
        </div>
      </>}
      {assign && <AssignModal g={g} posts={posts} {...assign} onClose={() => setAssign(null)} />}
      {detail && <PostDetails g={g} id={detail} onClose={() => setDetail('')} onAssign={(pid: string) => { setDetail(''); setAssign({ post0: pid }); }} onRes={(c: string) => setRes(c)} />}
      {res && <ResourceDetails g={g} cs={res} onClose={() => setRes('')} onAssign={(c: string) => { setRes(''); setAssign({ cs0: c }); }} />}
      {menu && <StatusModal g={g} callsign={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}
