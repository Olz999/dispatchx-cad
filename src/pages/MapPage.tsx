import { CAT_COLOURS, catName } from '../themes';
const catMark = (n: number) => (n === 5 ? 'URG' : n === 6 ? 'CATEGORY 5' : `CATEGORY ${n}`);
import { useEffect, useRef, useState } from 'react';
import { tileSig, tileCredit } from '../tiles';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { act, TZ } from '../store';
import { spacesOf } from './Shop';
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon } from '../ui';
import { chosenIcon, bldMeta, BUILDING_TYPES } from '../meta';
import { TYPE_NAME } from '../ui';
import { StatusModal } from '../StatusModal';
import { requestAllocate, openIncident, canDrag, BUSY, markerColours, statusText } from '../ui';

const CAT = CAT_COLOURS;
const LAYERS: [string, string][] = [['incidents', 'Incidents'], ['resources', 'Resources'], ['routes', 'Road routes'], ['crow', 'Straight lines (as the crow flies)'], ['ambulance', 'Ambulance Stations'], ['police', 'Police Stations'], ['fire', 'Fire Stations'], ['hospitals', 'Hospitals'], ['other', 'Other Buildings']];

const sig = (pts: [number, number][]) => `${pts.length}:${pts[0]}:${pts[pts.length - 1]}:${pts[pts.length >> 1]}`;
const mi = (m: number) => (m / 1609.34).toFixed(1);
const prettyAddr = (loc: string) => (loc || '').replace(/^(\d+[A-Za-z]?)\s+/, '$1, ').toUpperCase();

const esc = (x: any) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
const row = (k: string, v: string) => `<div class="pr"><span>${k}</span><b>${v}</b></div>`;
const UPN: Record<string, string> = { wash: 'Wash Bay', fuel: 'Fuel Bunker', workshop: 'Workshop' };
const when = (t: number) => { const d = new Date(t); return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ() })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ() })}`; };

/** Hover tip + click pop-out for each kind of marker. */
function describe(g: any, k: string): { tip: string; pop: string; off: number } {
  const T = (a: string, b: string) => `<b>${esc(a)}</b><span>${esc(b)}</span>`;
  if (k.startsWith('st:')) {
    const s = g.stations.find((x: any) => x.id === k.slice(3)); if (!s) return { tip: '', pop: '', off: 18 };
    const n = g.resources.filter((r: any) => r.stationId === s.id).length, cap = spacesOf(s), up = s.upgrades || {};
    const chips = [up.wash && 'Wash Bay', up.fuel && 'Fuel Bunker', up.workshop && 'Workshop', up.cells && `Extra Cells ×${up.cells}`, up.parking && `Additional Vehicle Parking ×${up.parking}`].filter(Boolean) as string[];
    const sName = s.service === 'fire' ? 'Fire' : s.service === 'police' ? 'Police' : 'Ambulance', bName = (BUILDING_TYPES.find((x) => x[0] === (s.code || 'STANDARD')) || [0, sName + ' Station'])[1];
    return { off: 20, tip: T(s.name, `${bName} · ${n}/${cap} vehicles`),
      pop: `<div class="ph"><span class="pi ${s.service === 'fire' ? 'red' : s.service === 'police' ? 'blue' : 'green'}"></span><h4>${esc(s.name)}</h4></div>${row('Type', bName)}${row('Service', sName)}${row('Address', esc(s.address || 'Not available yet'))}${row('Vehicles', `<em class="cap${n >= cap ? ' full' : ''}">${n}/${cap}</em>`)}${s.code === 'CUSTODY' ? row('Cells', `${s.cellsUsed || 0}/${s.cellsTotal ?? 10} in use`) : ''}${chips.length ? `<div class="pu"><small>Upgrades</small><div>${chips.map((c) => `<i>${esc(c)}</i>`).join('')}</div></div>` : ''}<button class="pbtn" data-pa="${k}">Manage Building</button>` };
  }
  if (k.startsWith('h:')) {
    const h = g.hospitals[+k.slice(2)]; if (!h) return { tip: '', pop: '', off: 18 };
    return { off: 20, tip: T(h.name, 'Hospital'), pop: `<div class="ph"><span class="pi red"></span><h4>${esc(h.name)}</h4></div>${row('Type', 'Hospital')}${row('Service', 'Ambulance')}${row('Address', esc(h.address || 'Not available'))}${h.bays != null ? row('Handover bays', String(h.bays)) : ''}<button class="pbtn" data-pa="${k}">Manage Building</button>` };
  }
  if (k.startsWith('inc:')) {
    const i = g.incidents.find((x: any) => x.id === k.slice(4)); if (!i) return { tip: '', pop: '', off: 14 };
    return { off: 10, tip: T(i.id, `${i.complaint || 'Incident'} · ${i.status}`),
      pop: `<div class="ph"><h4 class="mono">${esc(i.id)}</h4><span class="pstat">${esc(i.status)}</span></div><div class="pt">${esc(i.complaint || 'Incident')}</div><div class="pa">${esc(prettyAddr(i.location))}</div><div class="pc"><i style="background:${CAT[i.category]}"></i>${i.service === 'fire' ? 'Fire' : i.service === 'police' ? 'Police' : 'Ambulance'} — ${esc(catName(i.category))}</div>${i.linkedId ? `<div class="pm">Linked to ${esc(i.linkedId)}</div>` : ''}<div class="pm">Created: ${when(i.createdAt)}</div><button class="pbtn blue" data-pa="${k}">VIEW FULL DETAILS</button>` };
  }
  if (k.startsWith('res:')) {
    const r = g.resources.find((x: any) => x.callsign === k.slice(4)); if (!r) return { tip: '', pop: '', off: 14 };
    const st = statusText(r, g.clock.sim), road = r.roadM && ['MOBILE', 'TRANSPORTING', 'TO POST'].includes(r.status) ? `${mi(r.roadM)} mi by road, ${mi(r.crowM)} mi direct` : '';
    const moving = r.roadM && ['MOBILE', 'TRANSPORTING', 'TO POST'].includes(r.status), left = moving && r.etaAt > g.clock.sim ? Math.round((r.etaAt - g.clock.sim) / 1000) : 0;
    // Hover shows the route distance and the time to arrive, nothing else.
    return { off: 14, tip: `<b>${esc(st)}</b>` + (r.incidentId ? `<span>${esc(r.incidentId)}</span>` : '') + (moving ? `<span>${mi(r.roadM)} mi by road, ETA ${left > 0 ? String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0') : 'arriving'}</span>` : ''),
      pop: `<div class="ph"><h4 class="mono">${esc(r.callsign)}</h4><span class="pstat">${esc(st)}</span></div>${row('Type', esc(TYPE_NAME[r.type] || r.type))}${row('Station', esc(r.station || ''))}${row('Crew', String(r.crew ?? ''))}${r.incidentId ? row('Incident', `<span class="mono">${esc(r.incidentId)}</span>`) : ''}${road ? row('Distance', esc(road)) : ''}<button class="pbtn" data-pa="${k}">Change Status</button>` };
  }
  return { tip: '', pop: '', off: 14 };
}

export default function MapPage({ g }: { g: any }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tileLayer = useRef<L.TileLayer | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const lines = useRef(new Map<string, L.Polyline>());
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState<string | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    const md = g.settings.mapDefault || {};
    const m = L.map(el.current, { center: md.lat != null ? [md.lat, md.lng] : g.region.center, zoom: md.zoom || (g.region.radiusKm > 8 ? 12 : 13), zoomControl: true });
    // Tiles are served by the Electron main process: cached on disk, de-duplicated and rate limited.
    tileLayer.current = L.tileLayer('osmtile://t/{z}/{x}/{y}?s=' + tileSig(g.settings), { maxZoom: 19, keepBuffer: 4, updateWhenZooming: false, updateWhenIdle: false, attribution: tileCredit(g.settings) }).addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; markers.current.clear(); lines.current.clear(); };
  }, []);

  // A different tile server was chosen in Settings: reload the map pictures.
  useEffect(() => { tileLayer.current?.setUrl('osmtile://t/{z}/{x}/{y}?s=' + tileSig(g.settings)); }, [tileSig(g.settings)]);

  // Drag a free vehicle across the map and drop it on an incident. The vehicle stays where it is; it is just allocated.
  useEffect(() => {
    const c = el.current; if (!c) return;
    const down = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const t = (e.target as HTMLElement).closest('.mk.res[data-drag="1"]') as HTMLElement | null; if (!t) return;
      e.stopPropagation(); e.preventDefault();
      const cs = t.dataset.cs!, sx = e.clientX, sy = e.clientY;
      let ghost: HTMLElement | null = null, over: HTMLElement | null = null;
      const move = (ev: MouseEvent) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
          ghost = document.createElement('div'); ghost.className = 'dragghost'; ghost.textContent = cs; document.body.appendChild(ghost);
        }
        ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
        const hit = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('[data-inc]') as HTMLElement | null;
        if (hit !== over) { over?.classList.remove('dropover'); over = hit; over?.classList.add('dropover'); }
      };
      const up = async () => {
        window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
        const target = over?.dataset.inc; ghost?.remove(); over?.classList.remove('dropover');
        if (ghost && target) requestAllocate(cs, target);
      };
      window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    };
    const ctx = (e: MouseEvent) => { const t = (e.target as HTMLElement).closest('.mk.res') as HTMLElement | null; if (t?.dataset.cs) { e.preventDefault(); e.stopPropagation(); setMenu(t.dataset.cs); } };
    c.addEventListener('mousedown', down, true); c.addEventListener('contextmenu', ctx, true);
    return () => { c.removeEventListener('mousedown', down, true); c.removeEventListener('contextmenu', ctx, true); };
  }, []);

  // 'View on map' from an incident window: fly to that incident
  const focusAt = useRef(0);
  const mf = g.ui?.mapFocus;
  useEffect(() => {
    if (!mf || mf.at === focusAt.current) return;
    const first = focusAt.current === 0; focusAt.current = mf.at;
    if (first && Date.now() - mf.at > 15000) return;   // an old request from before this window opened
    map.current?.flyTo([mf.lat, mf.lng], 16);
  }, [mf?.at]);

  // Re-centre when the player starts a shift in another region
  useEffect(() => { map.current?.setView(g.region.center, g.region.radiusKm > 8 ? 12 : 13); }, [g.region.id]);

  useEffect(() => {
    const m = map.current; if (!m) return;
    const on = new Proxy(g.settings.mapLayers, { get: (t: any, k: string) => t[k] ?? true });
    const wantM = new Map<string, { lat: number; lng: number; html: string; size: [number, number]; anchor: [number, number]; tip?: string; pop?: string; off?: number; z: number; cls?: string }>();
    const wantL = new Map<string, { pts: [number, number][]; color: string; dashed: boolean; weight: number; faded: boolean }>();

    const AMB = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#fff" d="M1.5 5.5h12.2V16H1.5z"/><path fill="#fff" d="M13.7 8.2h4.3l3.5 3.6V16h-7.8z"/><path fill="#15803d" d="M15.4 9.5h2.2l2 2.2h-4.2z"/><path fill="#15803d" d="M6.2 7h1.9v2h2v1.9h-2v2H6.2v-2h-2V9h2z"/><circle cx="6" cy="17" r="2.5" fill="#fff" stroke="#15803d" stroke-width="1.4"/><circle cx="17.6" cy="17" r="2.5" fill="#fff" stroke="#15803d" stroke-width="1.4"/></svg>';
    if (on.fire) g.stations.filter((s: any) => s.service === 'fire').forEach((s: any) => wantM.set('st:' + s.id, { lat: s.lat, lng: s.lng, html: `<div class="mk bld stn fire">${renderToStaticMarkup(<Icon n={bldMeta(g, s).icon} size={20} />)}</div>`, size: [34, 34], anchor: [17, 17], z: 400 }));
    if (on.police) g.stations.filter((s: any) => s.service === 'police').forEach((s: any) => wantM.set('st:' + s.id, { lat: s.lat, lng: s.lng, html: `<div class="mk bld stn police">${renderToStaticMarkup(<Icon n={bldMeta(g, s).icon} size={20} />)}</div>`, size: [34, 34], anchor: [17, 17], z: 400 }));
    if (on.ambulance) g.stations.filter((s: any) => s.service !== 'fire' && s.service !== 'police').forEach((s: any) => wantM.set('st:' + s.id, { lat: s.lat, lng: s.lng, html: `<div class="mk bld stn">${chosenIcon(g, s) ? renderToStaticMarkup(<Icon n={chosenIcon(g, s)} size={20} />) : AMB}</div>`, size: [34, 34], anchor: [17, 17], z: 700 }));
    if (on.hospitals) g.hospitals.forEach((h: any, i: number) => wantM.set('h:' + i, { lat: h.lat, lng: h.lng, html: `<div class="mk bld hosp">${chosenIcon(g, h, true) ? renderToStaticMarkup(<Icon n={chosenIcon(g, h, true)} size={20} />) : 'H'}</div>`, size: [34, 34], anchor: [17, 17], z: 700 }));
    if (on.incidents) g.incidents.filter((i: any) => i.status !== 'CLEARED' && i.status !== 'CONVEYING' && i.status !== 'AT HOSPITAL').forEach((i: any) => wantM.set('inc:' + i.id, { lat: i.lat, lng: i.lng, cls: 'pinicon', html: `<div class="pinwrap" data-inc="${i.id}"><div class="mk inc sq" style="background:${CAT[i.category]}"><span class="cb">${catMark(i.category)}</span><span class="ad">${prettyAddr(i.location)}</span></div><i class="pinstem" style="background:${CAT[i.category]}"></i><i class="pindot" style="background:${CAT[i.category]}"></i></div>`, size: [290, 170], anchor: [145, 165], tip: `${i.id} · ${i.status}`, z: 400 }));
    g.resources.forEach((r: any) => {
      const inc = g.incidents.find((i: any) => i.id === r.incidentId);
      const [bg, fg] = markerColours(r, inc, CAT);
      const cls = `mk res sq${r.status === 'CLEAR' || r.status === 'AVAILABLE' ? ' clearpulse' : ''}${r.status === 'ALLOCATED' ? ' allocring' : ''}${r.status === 'CREW EMERGENCY' ? ' crewpulse' : ''}${canDrag(r.status) ? ' grab' : ''}`;
      if (on.resources) wantM.set('res:' + r.callsign, { lat: r.lat, lng: r.lng, html: `<div class="${cls}" data-cs="${r.callsign}" data-drag="${canDrag(r.status) ? 1 : 0}" style="background:${bg};color:${fg};--pc:${bg}">${r.callsign} (${r.type})</div>`, size: [Math.max(70, 18 + 7 * (`${r.callsign} (${r.type})`.length)), 24], anchor: [Math.max(70, 18 + 7 * (`${r.callsign} (${r.type})`.length)) / 2, 12], tip: `${r.callsign} · ${statusText(r, g.clock.sim)}` + (r.roadM && ['MOBILE', 'TRANSPORTING', 'TO POST'].includes(r.status) ? ` · ${mi(r.roadM)} mi by road, ${mi(r.crowM)} mi direct` : ''), z: 600 });
      if (on.routes && r.routeLine && r.routeLine.length > 1 && (r.status === 'MOBILE' || r.status === 'TRANSPORTING' || r.status === 'TO POST'))
        wantL.set('rt:' + r.callsign, { pts: r.routeLine, color: r.service === 'fire' ? '#dc2626' : r.service === 'police' ? '#2563eb' : '#16a34a', dashed: false, weight: 4, faded: r.status === 'TO POST' });
      if (on.crow && r.dest && (r.status === 'MOBILE' || r.status === 'TRANSPORTING' || r.status === 'TO POST'))
        wantL.set('cr:' + r.callsign, { pts: [[r.lat, r.lng], [r.dest.lat, r.dest.lng]], color: '#334155', dashed: true, weight: 4, faded: false });
    });

    for (const [k, w] of wantM) { const x = describe(g, k); w.tip = x.tip; w.pop = x.pop; w.off = x.off; }
    for (const [k, mk] of markers.current) if (!wantM.has(k)) { mk.remove(); markers.current.delete(k); }
    for (const [k, w] of wantM) {
      let mk = markers.current.get(k);
      if (!mk) {
        mk = L.marker([w.lat, w.lng], { icon: L.divIcon({ className: w.cls || '', html: w.html, iconSize: w.size, iconAnchor: w.anchor }), zIndexOffset: w.z }).addTo(m);
        (mk as any)._html = w.html; (mk as any)._pop = w.pop;
        if (w.tip) mk.bindTooltip(w.tip, { className: 'vtip', direction: 'top', offset: [0, -(w.off ?? 14)], opacity: 1 });
        if (w.pop) mk.bindPopup(w.pop, { className: 'vpop', offset: [0, -(w.off ?? 14)], minWidth: 250, maxWidth: 300, autoPanPadding: [24, 24], closeButton: true });
        mk.on('tooltipopen', () => { if (mk!.isPopupOpen()) mk!.closeTooltip(); });
        mk.on('dblclick', (ev: any) => { L.DomEvent.stopPropagation(ev); mk!.closePopup(); more(k); });
        markers.current.set(k, mk);
      } else {
        mk.setLatLng([w.lat, w.lng]);
        if ((mk as any)._html !== w.html) { mk.setIcon(L.divIcon({ className: w.cls || '', html: w.html, iconSize: w.size, iconAnchor: w.anchor })); (mk as any)._html = w.html; }
        if (w.tip) mk.setTooltipContent(w.tip);
        if (w.pop && (mk as any)._pop !== w.pop) { (mk as any)._pop = w.pop; mk.setPopupContent(w.pop); }
      }
    }
    for (const [k, ln] of lines.current) if (!wantL.has(k)) { ln.remove(); lines.current.delete(k); }
    for (const [k, w] of wantL) {
      let ln = lines.current.get(k);
      if (!ln) { ln = L.polyline(w.pts, { color: w.color, weight: w.weight, opacity: w.faded ? 0.5 : w.weight > 2 ? 0.9 : 0.8, dashArray: w.dashed ? (w.weight > 2 ? '6 8' : '1 6') : undefined }).addTo(m); (ln as any)._sig = sig(w.pts); lines.current.set(k, ln); }
      else { if ((ln as any)._sig !== sig(w.pts)) { ln.setLatLngs(w.pts); (ln as any)._sig = sig(w.pts); } const sk = `${w.color}${w.faded}${w.dashed}${w.weight}`; if ((ln as any)._sk !== sk) { (ln as any)._sk = sk; ln.setStyle({ color: w.color, opacity: w.faded ? 0.5 : w.weight > 2 ? 0.9 : 0.8, dashArray: w.dashed ? (w.weight > 2 ? '6 8' : '1 6') : undefined }); } }
    }
  }, [g.resources, g.incidents, g.stations, g.hospitals, g.settings.mapLayers, g.settings.buildingIcons, g.settings.buildingTypeIcons, g.clock.sim]);

  // Double click: open the full record. Single click only shows the pop-out (see describe()).
  const more = (k: string) => {
    if (k.startsWith('inc:')) openIncident(k.slice(4));
    else if (k.startsWith('res:')) setMenu(k.slice(4));
    else if (k.startsWith('st:')) { try { sessionStorage.setItem('vc-sel-bld', k.slice(3)); } catch {} window.location.hash = '#/buildings'; }
    else if (k.startsWith('h:')) window.location.hash = '#/hospitals';
  };
  const moreRef = useRef(more); moreRef.current = more;
  useEffect(() => {
    const m = map.current; if (!m) return;
    const open = (e: any) => {
      try { e.popup._source?.closeTooltip(); } catch {}
      const root: HTMLElement | undefined = e.popup.getElement(); if (!root || (root as any)._bound) return; (root as any)._bound = true;
      root.addEventListener('click', (ev) => {
        const b = (ev.target as HTMLElement).closest('[data-pa]') as HTMLElement | null; if (!b) return;
        m.closePopup(); moreRef.current(b.dataset.pa!);
      });
    };
    m.on('popupopen', open); return () => { m.off('popupopen', open); };
  }, []);

  const find = (e: React.FormEvent) => {
    e.preventDefault();
    const t = q.trim().toLowerCase(); if (!t || !map.current) return;
    const inc = g.incidents.find((i: any) => (i.id + ' ' + i.location).toLowerCase().includes(t));
    const res = g.resources.find((r: any) => r.callsign.toLowerCase() === t);
    const hit = res || inc; if (hit) map.current.flyTo([hit.lat, hit.lng], 16);
  };

  return (
    <div className="mapwrap">
      <div ref={el} className="map" />
      {menu && <StatusModal g={g} callsign={menu} onClose={() => setMenu(null)} />}
      <form className="mapsearch card" onSubmit={find}>
        <input placeholder="Find an incident ID, address or callsign…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary small" type="submit">Go</button>
      </form>
      <div className="layers card">
        <b>Layers</b>
        {LAYERS.map(([k, label]) => (
          <label className="check" key={k}>
            <input type="checkbox" checked={g.settings.mapLayers[k] ?? true} onChange={(e) => act({ type: 'SETTINGS_SET', patch: { mapLayers: { [k]: e.target.checked } } })} />{label}
          </label>
        ))}
      </div>
    </div>
  );
}
