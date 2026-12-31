import { tileSig, tileCredit } from './tiles';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from './ui';

/** A map the player clicks to choose where something goes, then a short review before anything is bought. */
export function PlaceMap({ g, title, sub, summary, defaultName, confirmLabel, onConfirm, onClose, free }: any) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.CircleMarker | null>(null);
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [name, setName] = useState(defaultName || '');
  const [step, setStep] = useState<'place' | 'review'>('place');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!el.current) return;
    const c = g.stations.length ? [g.stations[0].lat, g.stations[0].lng] : g.region.center;
    const m = L.map(el.current, { center: c as any, zoom: 13, zoomControl: true });
    L.tileLayer('osmtile://t/{z}/{x}/{y}?s=' + tileSig(g.settings), { maxZoom: 19, attribution: tileCredit(g.settings) }).addTo(m);
    L.circle(g.region.center, { radius: g.region.radiusKm * 1250, color: '#64748b', weight: 1, dashArray: '6 6', fill: false, interactive: false }).addTo(m);
    for (const s of g.stations) L.circleMarker([s.lat, s.lng], { radius: 6, color: '#2563eb', fillColor: '#2563eb', fillOpacity: .9 }).bindTooltip(s.name).addTo(m);
    for (const h of g.hospitals) L.circleMarker([h.lat, h.lng], { radius: 6, color: '#dc2626', fillColor: '#dc2626', fillOpacity: .9 }).bindTooltip(h.name).addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => {
      setErr(''); setPos([e.latlng.lat, e.latlng.lng]);
      if (pin.current) pin.current.setLatLng(e.latlng); else pin.current = L.circleMarker(e.latlng, { radius: 10, color: '#16a34a', fillColor: '#22c55e', fillOpacity: .9, weight: 3 }).addTo(m);
    });
    map.current = m; setTimeout(() => m.invalidateSize(), 50);
    return () => { m.remove(); map.current = null; pin.current = null; };
  }, []);

  const [addr, setAddr] = useState<string | null>('');
  useEffect(() => {
    if (!pos) { setAddr(''); return; }
    setAddr(null); let live = true;
    const t = setTimeout(async () => { try { const a = await (window as any).api?.placeAddress?.(pos[0], pos[1]); if (live) setAddr(a || ''); } catch { if (live) setAddr(''); } }, 500);
    return () => { live = false; clearTimeout(t); };
  }, [pos?.[0], pos?.[1]]);

  const go = async () => {
    setBusy(true); const r = await onConfirm(pos![0], pos![1], name.trim()); setBusy(false);
    if (r && r.ok === false) { setErr(r.error || 'That did not work.'); setStep('place'); }
  };
  return (
    <div className="overlay" onMouseDown={(e) => { if (!free && e.target === e.currentTarget) onClose(); }}>
      <div className="modal xwide placemap" role="dialog" aria-modal="true" aria-label={title}>
        {!free && <button className="modal-x" onClick={onClose} aria-label="Close"><Icon n="x" size={16} /></button>}
        <h2 className="modal-h info"><Icon n="pin" size={20} /> {title}</h2>
        <p className="modal-sub">{step === 'place' ? sub : 'Check the details, then confirm.'}</p>
        <div ref={el} className="pm-map" style={{ display: step === 'place' ? 'block' : 'none' }} />
        {step === 'place' && <>
          {err && <div className="warnbox danger"><Icon n="warn" size={16} /><div>{err}</div></div>}
          <div className="pm-row">
            <label className="pm-name"><span>Name</span><input className="search" style={{ marginBottom: 0 }} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Give it a name" /></label>
            <div className="muted small pm-hint">{pos ? <>Selected <b>{addr === null ? 'Looking up address…' : addr || 'Address not available'}</b></> : 'Click the map to choose a place. The dashed ring is your play area.'}</div>
          </div>
        </>}
        {step === 'review' && pos && <div className="hp-confirm">
          <div className="hp-big"><Icon n="pin" size={18} /> <b>{name || defaultName}</b></div>
          {summary}
          <div className="kv"><span>Address</span><b>{addr === null ? 'Looking up…' : addr || 'Not available'}</b></div>
        </div>}
        <div className="modal-foot">
          {step === 'place' ? <>
            {!free && <button className="btn" onClick={onClose}>Cancel</button>}
            <button className="btn primary" disabled={!pos || !name.trim()} onClick={() => setStep('review')}>Next: Review</button>
          </> : <>
            <button className="btn" onClick={() => setStep('place')} disabled={busy}>Back</button>
            <button className="btn primary" onClick={go} disabled={busy}>{confirmLabel || 'Confirm'}</button>
          </>}
        </div>
      </div>
    </div>
  );
}
