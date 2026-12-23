// Region data: download real roads, addresses and emergency buildings from OpenStreetMap (Overpass),
// store them locally once, and load them for routing and incident addresses.
// Everything goes through the shared network layer, so it is cached, de-duplicated and rate limited.
const fs = require('fs');
const path = require('path');
const { bboxFromCenter, splitBbox, PointIndex, hav } = require('./geo');

const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const PRESETS = [
  { id: 'dartford', name: 'Dartford & Thameside', center: [51.445, 0.27], radiusKm: 8 },
  { id: 'maidstone', name: 'Maidstone', center: [51.272, 0.529], radiusKm: 6 },
  { id: 'canterbury', name: 'Canterbury', center: [51.28, 1.08], radiusKm: 6 },
  { id: 'bromley', name: 'Bromley', center: [51.405, 0.015], radiusKm: 6 },
  { id: 'croydon', name: 'Croydon', center: [51.376, -0.098], radiusKm: 6 },
  { id: 'birmingham', name: 'Birmingham', center: [52.486, -1.89], radiusKm: 6 },
  { id: 'manchester', name: 'Manchester', center: [53.481, -2.243], radiusKm: 6 },
  { id: 'leeds', name: 'Leeds', center: [53.801, -1.549], radiusKm: 6 },
  { id: 'cardiff', name: 'Cardiff', center: [51.482, -3.179], radiusKm: 6 },
  { id: 'edinburgh', name: 'Edinburgh', center: [55.953, -3.188], radiusKm: 6 },
];

// Road class index matches SPEED_KPH in router-worker.js
const HIGHWAY_CLASS = {
  motorway: 0, motorway_link: 0, trunk: 1, trunk_link: 1, primary: 2, primary_link: 2,
  secondary: 3, secondary_link: 3, tertiary: 4, tertiary_link: 4,
  unclassified: 5, residential: 5, living_street: 6,
};
const ROAD_FILTER = Object.keys(HIGHWAY_CLASS).join('|');

// One small request per tile that returns roads, addresses and emergency buildings together.
const tileQuery = (b) => {
  const bb = b.map((n) => n.toFixed(5)).join(',');
  return `[out:json][timeout:25];way["highway"~"^(${ROAD_FILTER})$"]["access"!~"^(private|no)$"](${bb})->.r;.r out body;.r >;out skel qt;` +
    `nwr["addr:housenumber"]["addr:street"](${bb});out center tags qt;` +
    `(nwr["amenity"="hospital"](${bb});nwr["emergency"="ambulance_station"](${bb});nwr["amenity"="police"](${bb});nwr["amenity"="fire_station"](${bb}););out center tags;`;
};
const TILE_KM = 3.5;

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'region';

function createRegions({ dir, net, overpassUrls = OVERPASS, requestTimeoutMs = 30000 }) {
  fs.mkdirSync(dir, { recursive: true });
  const roadsFile = (id) => path.join(dir, `${id}.roads.json`);
  const metaFile = (id) => path.join(dir, `${id}.meta.json`);

  // Check a reply from Overpass. Returns the parsed JSON, or a short sentence saying what was wrong.
  function checkOverpass(buf) {
    const head = buf.subarray(0, 400).toString('utf8').trimStart();
    if (!head.startsWith('{')) return 'The map server sent a busy or error page instead of map data';
    let json;
    try { json = JSON.parse(buf.toString('utf8')); } catch { return 'The map data was cut off before it finished'; }
    if (!Array.isArray(json.elements)) return 'The map server reply had no map data in it';
    if (json.remark && /runtime error|timed out|out of memory|too busy|rate_limited/i.test(json.remark)) return 'The map server ran out of time on that area';
    return json;
  }

  async function fetchTile(bbox, ctx, start) {
    const query = tileQuery(bbox), key = 'overpass2:' + query;
    for (let pass = 0; pass < 2; pass++) {
      let parsed = null;
      const validate = (buf) => { const r = checkOverpass(buf); if (typeof r === 'string') return r; parsed = r; return null; };
      const buf = await net.cachedFetch(key, overpassUrls, {
        ttlMs: 30 * 24 * 3600 * 1000, ext: 'json',
        init: { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query) },
        limits: { perSecond: 1, burst: 2, retries: 2, timeoutMs: requestTimeoutMs, start, maxWaitMs: 20000 },
        validate, onEvent: ctx.onEvent, signal: ctx.signal,
      });
      const json = parsed || (() => { const r = checkOverpass(buf); return typeof r === 'string' ? null : r; })();
      if (json) return json.elements;
      net.invalidate(key, 'json');    // a damaged file saved earlier: fetch it again
    }
    throw new Error('The map data kept arriving damaged');
  }

  // Overpass JSON -> compact files. Exported separately so it can be tested without a network.
  function convert({ roadEls, addrEls, bldEls }) {
    const nodes = {}; const ways = new Map();
    for (const e of roadEls) {
      if (e.type === 'node' && !e.tags) nodes[e.id] = [Math.round(e.lat * 1e5) / 1e5, Math.round(e.lon * 1e5) / 1e5];
      else if (e.type === 'way' && e.tags) {
        const h = HIGHWAY_CLASS[e.tags.highway]; if (h === undefined) continue;
        let o = 0;
        const ow = e.tags.oneway;
        if (ow === 'yes' || ow === 'true' || ow === '1') o = 1; else if (ow === '-1') o = -1;
        else if (e.tags.highway === 'motorway' || e.tags.junction === 'roundabout') o = 1;
        ways.set(e.id, [h, o, e.nodes]);
      }
    }
    const addresses = []; const seen = new Set();
    for (const e of addrEls) {
      const t = e.tags || {}; const la = e.lat ?? e.center?.lat, ln = e.lon ?? e.center?.lon;
      if (la == null || !t['addr:housenumber'] || !t['addr:street']) continue;
      const k = `${t['addr:housenumber']}|${t['addr:street']}|${t['addr:postcode'] || ''}`;
      if (seen.has(k)) continue; seen.add(k);
      addresses.push([Math.round(la * 1e5) / 1e5, Math.round(ln * 1e5) / 1e5, t['addr:housenumber'], t['addr:street'], t['addr:postcode'] || '', t['addr:city'] || t['addr:suburb'] || t['addr:town'] || '']);
    }
    const buildings = { hospital: [], ambulance: [], police: [], fire: [] }; const seenB = new Set();
    for (const e of bldEls) {
      if (!e.tags || !(e.tags.amenity === 'hospital' || e.tags.emergency === 'ambulance_station' || e.tags.amenity === 'police' || e.tags.amenity === 'fire_station')) continue;
      const bk = e.type + e.id; if (seenB.has(bk)) continue; seenB.add(bk);
      const t = e.tags || {}; const la = e.lat ?? e.center?.lat, ln = e.lon ?? e.center?.lon;
      if (la == null) continue;
      const row = [la, ln, t.name || '', t.emergency === 'yes' || t['healthcare:speciality'] === 'emergency' ? 1 : 0];
      if (t.amenity === 'hospital') buildings.hospital.push(row);
      else if (t.emergency === 'ambulance_station') buildings.ambulance.push(row);
      else if (t.amenity === 'police') buildings.police.push(row);
      else if (t.amenity === 'fire_station') buildings.fire.push(row);
    }
    return { roads: { v: 1, nodes, ways: [...ways.values()] }, addresses, buildings };
  }

  function save(id, meta, converted) {
    fs.writeFileSync(roadsFile(id), JSON.stringify(converted.roads));
    fs.writeFileSync(metaFile(id), JSON.stringify({ v: 1, ...meta, addresses: converted.addresses, buildings: converted.buildings }));
  }

  const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };

  async function download({ id, name, center, radiusKm }, onProgress, { signal } = {}) {
    const bbox = bboxFromCenter(center[0], center[1], radiusKm);
    const stepLat = TILE_KM / 111.2, stepLng = TILE_KM / (111.2 * Math.cos(center[0] * Math.PI / 180));
    const tiles = splitBbox(bbox, stepLat, stepLng);
    const total = tiles.length + 1;
    const t0 = Date.now();
    let done = 0, message = 'Starting download', bytes = 0, reused = 0, requests = 0, server = '', note = '', lastEmit = 0, failedNow = 0;
    const samples = [];
    const emit = (force) => {
      const now = Date.now();
      if (!force && now - lastEmit < 250) return;
      lastEmit = now;
      samples.push([now, bytes]); while (samples.length > 2 && now - samples[0][0] > 6000) samples.shift();
      const span = (now - samples[0][0]) / 1000;
      const rate = span > 0.5 ? (bytes - samples[0][1]) / span : 0;
      if (onProgress) onProgress({ done, total, message, bytes, reused, rate, elapsedSec: (now - t0) / 1000, requests, server, note });
    };
    const ctx = {
      signal,
      onEvent: (e) => {
        if (e.type === 'request') { requests++; server = hostOf(e.url); emit(true); }
        else if (e.type === 'bytes') { bytes += e.n; emit(false); }
        else if (e.type === 'cache') { reused += e.n; emit(true); }
        else if (e.type === 'problem') { note = `${e.problem}. Switching to another map server`; emit(true); }
        else if (e.type === 'wait') { note = `${e.reason}. Trying again in ${Math.ceil(e.ms / 1000)}s`; emit(true); }
      },
    };
    const label = () => `Downloading map area ${Math.min(done + 1, tiles.length)} of ${tiles.length}`;
    message = label(); emit(true);

    // Several mirrors are asked at the same time. A tile that fails is put back in the queue for another worker.
    const results = new Array(tiles.length).fill(null);
    const queue = tiles.map((_, i) => ({ i, tries: 0 }));
    const workers = Math.max(1, Math.min(overpassUrls.length, 3));
    let fatal = null, ok = 0, bad = 0;
    const worker = async (w) => {
      while (!fatal) {
        if (signal && signal.aborted) return;
        const job = queue.shift(); if (!job) return;
        try {
          results[job.i] = await fetchTile(tiles[job.i], ctx, w + job.tries);
          done++; ok++; bad = 0; note = ''; message = label(); emit(true);
        } catch (e) {
          if (e.cancelled || e.fatal) { fatal = e; return; }
          job.tries++; bad++;
          if (!ok && bad >= workers * 3) { fatal = new Error('The map servers are not answering right now. Please try again in a few minutes.'); return; }
          if (job.tries < 3) { queue.push(job); note = `${e.message}. Will try that area again shortly`; emit(true); }
          else failedNow++;
        }
      }
    };
    await Promise.all(Array.from({ length: workers }, (_, w) => worker(w)));
    if (signal && signal.aborted) { const e = new Error('Cancelled'); e.cancelled = true; throw e; }
    if (fatal) throw fatal;
    const got = results.filter(Boolean);
    if (!got.length) throw new Error('The map servers are not answering right now. Please try again in a few minutes.');

    message = 'Preparing map data'; note = ''; emit(true);
    await new Promise((r) => setTimeout(r, 50));
    const all = []; for (const r of got) for (const e of r) all.push(e);
    const conv = convert({ roadEls: all, addrEls: all, bldEls: all });
    save(id, { id, name, center, radiusKm, bbox, savedAt: Date.now() }, conv);
    done = total; message = 'Done'; emit(true);
    return { ...stats(id), missing: failedNow, tiles: tiles.length };
  }

  function stats(id) {
    try {
      const m = JSON.parse(fs.readFileSync(metaFile(id), 'utf8'));
      return { id, addresses: m.addresses.length, hospitals: m.buildings.hospital.length, savedAt: m.savedAt };
    } catch { return null; }
  }

  function has(id) { return fs.existsSync(roadsFile(id)) && fs.existsSync(metaFile(id)); }

  // The "world" the game engine reads: addresses, hospitals, nearest street lookups.
  function loadWorld(id) {
    const m = JSON.parse(fs.readFileSync(metaFile(id), 'utf8'));
    const idx = new PointIndex();
    for (const a of m.addresses) idx.add(a[0], a[1], a);
    return { id, meta: m, index: idx, buildings: m.buildings };
  }

  async function search(text) {
    const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=gb&q=' + encodeURIComponent(text);
    const buf = await net.cachedFetch('nominatim:' + text.toLowerCase(), url, {
      ttlMs: 30 * 24 * 3600 * 1000, ext: 'json', limits: { host: 'nominatim', perSecond: 1, burst: 1, retries: 3 },
    });
    return JSON.parse(buf.toString('utf8')).map((r) => ({
      id: slug(r.name || r.display_name.split(',')[0]) + '-' + String(r.place_id).slice(-4),
      name: r.display_name.split(',').slice(0, 2).join(',').trim(),
      center: [Number(r.lat), Number(r.lon)], radiusKm: 6,
    }));
  }

  return { PRESETS, roadsFile, metaFile, convert, save, download, stats, has, loadWorld, search };
}

module.exports = { createRegions, PRESETS, HIGHWAY_CLASS, hav };
