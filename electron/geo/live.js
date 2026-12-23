// "Live map mode": no big downloads. Addresses, travel routes and emergency buildings are fetched
// on demand from OpenStreetMap-based services, in small requests, and cached on this computer.
//   - Nominatim  : turns a random spot into a real street address (collected into a growing library)
//   - OSRM       : real road routes and journey times (one route per vehicle, one table for ETA lists)
//   - Overpass   : one tiny request per region for hospitals / ambulance, police and fire stations
const fs = require('fs');
const path = require('path');
const { hav, bboxFromCenter, pickHouseNumber } = require('./geo');

const OSRM = ['https://router.project-osrm.org', 'https://routing.openstreetmap.de/routed-car'];
const NOMINATIM = 'https://nominatim.openstreetmap.org';
const BLUE_LIGHT = 0.8;          // blue-light journeys take about 80% of a normal car journey
const FALLBACK_MS = 11;          // m/s used when no route can be had
const LIB_QUICK = 40, LIB_MAX = 300;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const d2 = (a, b) => hav(a[0], a[1], b[0], b[1]);
const EMPTY = () => ({ hospital: [], ambulance: [], police: [], fire: [] });
const DAY = 24 * 3600 * 1000;

function createLive({ net, dir, overpassUrls, convertBuildings, onChange = () => {}, osrm = OSRM, nominatim = NOMINATIM }) {
  fs.mkdirSync(dir, { recursive: true });
  const st = { routesOk: 0, routesFailed: 0, lastRouteMs: 0, lastServer: '', lastError: '', addrFailed: 0, buildings: 'idle' };
  const diag = { sampled: 0, exact: 0, road: 0, building: 0, none: 0, outside: 0, dead: 0, offroad: 0 };
  let region = null, token = 0, lib = [], recent = [], saveT = null, accept = null;
  const world = { id: null, live: true, meta: null, buildings: EMPTY(), index: { random: () => null, nearest: () => null, add() {} } };
  const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };
  const onEvent = (e) => { if (e.type === 'request') st.lastServer = hostOf(e.url); };

  // ---------- routing ----------
  const okCodes = new Set(['Ok', 'NoRoute', 'NoSegment']);
  const jsonCheck = (codeCheck) => (buf) => {
    let j; try { j = JSON.parse(buf.toString('utf8')); } catch { return 'The routing service sent something that was not route data'; }
    if (codeCheck && !codeCheck(j)) return `The routing service could not answer (${j.code || 'unknown'})`;
    return null;
  };
  const coord = (p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`;

  async function osrmRoute(from, to) {
    const cs = `${coord(from)};${coord(to)}`;
    const t0 = Date.now();
    try {
      const buf = await net.cachedFetch('osrm:route2:' + cs, osrm.map((b) => `${b}/route/v1/driving/${cs}?overview=full&geometries=geojson&steps=true`), {
        ttlMs: 7 * DAY, ext: 'json', validate: jsonCheck((j) => okCodes.has(j.code)), onEvent,
        limits: { perSecond: 2, burst: 3, retries: 3, timeoutMs: 6000, maxWaitMs: 4000 },
      });
      const j = JSON.parse(buf.toString('utf8')); const r = j.routes && j.routes[0];
      if (!r) throw new Error('No road route found between those points');
      const road = r.geometry.coordinates.map((c) => [c[1], c[0]]);
      // The router snaps to the nearest road, so join the exact start and end points on with short off-road links.
      const OFF = 9;   // m/s on the short link between a building and the road
      const head = d2(from, road[0]), tail = d2(road[road.length - 1], to);
      const pts = (head > 3 ? [from] : []).concat(road, tail > 3 ? [to] : []);
      const roadSec = Math.max(5, r.duration * BLUE_LIGHT);
      let roadLen = 0; for (let i = 1; i < road.length; i++) roadLen += d2(road[i - 1], road[i]);
      const cum = []; let t = 0; if (head > 3) { cum.push(0); t = head / OFF; }
      for (let i = 0; i < road.length; i++) { if (i) t += roadLen ? (d2(road[i - 1], road[i]) / roadLen) * roadSec : 0; cum.push(t); }
      if (tail > 3) { t += tail / OFF; cum.push(t); }
      // Road name for every point on the route (from the router's turn-by-turn steps), so a moving vehicle can show where it is.
      let names = null;
      try {
        const steps = (r.legs || []).flatMap((l) => l.steps || []);
        const tot = steps.reduce((a, x) => a + (x.distance || 0), 0);
        if (steps.length && tot > 0) {
          const ends = []; let acc = 0; let last = '';
          for (const x of steps) { acc += x.distance || 0; const nm = (x.name || x.ref || '').trim() || last; if (nm) last = nm; ends.push([acc / tot, nm]); }
          const first = (ends.find((e) => e[1]) || ['', ''])[1];
          names = []; let k = 0, d = 0;
          const nroad = road.length;
          const lead = head > 3 ? 1 : 0;
          for (let i = 0; i < pts.length; i++) {
            const ri = i - lead;
            if (ri <= 0) { names.push(first); continue; }
            if (ri < nroad) d += d2(road[ri - 1], road[ri]);
            const f = roadLen ? Math.min(1, d / roadLen) : 1;
            while (k < ends.length - 1 && ends[k][0] < f) k++;
            names.push(ends[k][1] || first);
          }
        }
      } catch { names = null; }
      st.routesOk++; st.lastRouteMs = Date.now() - t0; st.lastError = '';
      return { pts, cum, total: t, names };
    } catch (e) { st.routesFailed++; st.lastError = e.message; throw e; }
  }

  async function osrmEta(froms, to) {
    const out = new Array(froms.length).fill(null);
    for (let a = 0; a < froms.length; a += 80) {
      const chunk = froms.slice(a, a + 80);
      const cs = chunk.concat([to]).map(coord).join(';');
      const src = chunk.map((_, i) => i).join(';');
      try {
        const buf = await net.fetchBuffer(osrm.map((b) => `${b}/table/v1/driving/${cs}?sources=${src}&destinations=${chunk.length}&annotations=duration,distance`), {}, {
          retries: 2, timeoutMs: 6000, maxWaitMs: 4000, perSecond: 2, burst: 3, onEvent,
          validate: jsonCheck((j) => j.code === 'Ok' && Array.isArray(j.durations)),
        });
        const j = JSON.parse(buf.toString('utf8'));
        j.durations.forEach((row, i) => { if (row[0] != null) out[a + i] = { sec: row[0] * BLUE_LIGHT, dist: j.distances && j.distances[i] ? j.distances[i][0] : null }; });
        st.routesOk++;
      } catch (e) { st.routesFailed++; st.lastError = e.message; }
    }
    return out;
  }

  // Nearest drivable road to a point: its name and how far away it is. Used to make sure a call is never plotted
  // in the middle of a field, on a motorway, or anywhere an ambulance could not get to.
  async function osrmNearest(lat, lng) {
    const cs = `${lng.toFixed(6)},${lat.toFixed(6)}`;
    const buf = await net.cachedFetch('osrm:near:' + cs, osrm.map((b) => `${b}/nearest/v1/driving/${cs}?number=1`), {
      ttlMs: 30 * DAY, ext: 'json', validate: jsonCheck((j) => okCodes.has(j.code) || j.code === 'NoSegment'), onEvent,
      limits: { perSecond: 2, burst: 3, retries: 2, timeoutMs: 6000, maxWaitMs: 4000 },
    });
    const j = JSON.parse(buf.toString('utf8')); const w = j.waypoints && j.waypoints[0];
    return w ? { dist: w.distance, name: w.name || '' } : null;
  }
  async function spotOk(row) {
    try {
      const n = await osrmNearest(row[0], row[1]);
      if (!n || /^M\d+/i.test(n.name)) return false;           // no road nearby, or a motorway
      return n.dist <= (row[7] === 1 ? 35 : 80);                  // beside a road (made-up number) / a real numbered address
    } catch { return row[7] === 0; }                               // service unreachable: only trust real numbered addresses
  }

  // ---------- addresses ----------
  const libFile = () => path.join(dir, `addresses5-${region.id}.json`);
  let pending = null;
  const flush = () => { clearTimeout(saveT); saveT = null; if (pending) { try { fs.writeFileSync(pending.file, JSON.stringify(pending.rows)); } catch {} pending = null; } };
  function saveLib() { pending = { file: libFile(), rows: lib }; if (!saveT) saveT = setTimeout(flush, 2000); }

  // OpenStreetMap does not have a house number on every building, and where it does not the address service
  // answers with just the road. Rather than skip those areas (which bunches calls wherever the data is best),
  // we use the real road: its name and postcode, a point right beside it, and a made-up house number.
  const CALL_ROADS = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'living_street', 'road']);
  function snapBesideRoad(geo, lat, lng) {
    const lines = geo.type === 'LineString' ? [geo.coordinates] : geo.type === 'MultiLineString' ? geo.coordinates : null;
    if (!lines) return null;
    const k = Math.cos((lat * Math.PI) / 180), M = 111200;
    const px = lng * M * k, py = lat * M; let best = null;
    for (const line of lines) for (let i = 1; i < line.length; i++) {
      const ax = line[i - 1][0] * M * k, ay = line[i - 1][1] * M, bx = line[i][0] * M * k, by = line[i][1] * M;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy; let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const qx = ax + t * dx, qy = ay + t * dy, d = Math.hypot(px - qx, py - qy);
      if (!best || d < best.d) best = { d, qx, qy };
    }
    if (!best || best.d > 60) return null;          // the road we were told about is not actually near the spot we asked about
    let ox = px - best.qx, oy = py - best.qy; const n = Math.hypot(ox, oy) || 1;
    const side = 9;                                  // metres from the road centre, towards where we asked
    const x = best.qx + (ox / n) * side, y = best.qy + (oy / n) * side;
    return [y / M, x / (M * k)];
  }

  /** The street address of a place (a building the player owns): number, road, area and postcode. Cached for a month. */
  async function placeAddress(lat, lng) {
    const url = `${nominatim}/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`;
    const buf = await net.cachedFetch(`place1:${lat.toFixed(4)},${lng.toFixed(4)}`, url, { ttlMs: 30 * DAY, ext: 'json', validate: jsonCheck(null), onEvent,
      limits: { host: 'nominatim', perSecond: 1, burst: 1, retries: 2, timeoutMs: 10000, maxWaitMs: 15000 } });
    const a = (JSON.parse(buf.toString('utf8')) || {}).address; if (!a) return null;
    const road = a.road || a.pedestrian || a.footway || '';
    const street = a.house_number && road ? `${a.house_number} ${road}` : (a.house_name && road ? `${a.house_name}, ${road}` : road);
    const place = a.suburb || a.town || a.city || a.village || '';
    const text = [street, place, a.postcode].filter(Boolean).join(', ');
    return text || null;
  }

  async function reverse(lat, lng) {
    const url = `${nominatim}/reverse?format=jsonv2&zoom=18&addressdetails=1&polygon_geojson=1&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`;
    const buf = await net.cachedFetch(`rev2:${lat.toFixed(4)},${lng.toFixed(4)}`, url, {
      ttlMs: 30 * DAY, ext: 'json', validate: jsonCheck(null), onEvent,
      limits: { host: 'nominatim', perSecond: 1, burst: 1, retries: 2, timeoutMs: 10000, maxWaitMs: 8000 },
    });
    const j = JSON.parse(buf.toString('utf8')); const a = j.address; if (!a) return null;
    const place = a.suburb || a.town || a.city || a.village || '';
    if (a.house_number) {
      const street = a.road || a.pedestrian || a.footway; if (!street) return null;
      diag.exact++; return [Number(j.lat), Number(j.lon), a.house_number, street, a.postcode || '', place, areasOf(a), 0];
    }
    if (a.road) {
      const num = String(1 + Math.floor(Math.random() * 79));
      const g = j.geojson;
      // A road: put the pin just beside it.
      if (g && (g.type === 'LineString' || g.type === 'MultiLineString')) {
        if (j.category === 'highway' && !CALL_ROADS.has(j.type)) return null;      // footpaths, motorways, tracks ...
        const pt = snapBesideRoad(g, lat, lng); if (!pt) return null;
        diag.road++; return [pt[0], pt[1], num, a.road, a.postcode || '', place, areasOf(a), 1];
      }
      // A building with no house number: use the building's own position. Fields, pitches, car parks, golf courses
      // and other places are never used.
      const rl = Number(j.lat), rn = Number(j.lon);
      if ((j.category === 'building' || (j.category === 'place' && j.type === 'house')) && Number.isFinite(rl) && hav(rl, rn, lat, lng) <= 150) { diag.building++; return [rl, rn, num, a.road, a.postcode || '', place, areasOf(a), 1]; }
    }
    return null;
  }
  const SKIP = new Set(['road', 'house_number', 'postcode', 'country', 'country_code', 'pedestrian', 'footway', 'neighbourhood', 'house_name']);
  const areasOf = (a) => Object.entries(a).filter(([k, v]) => !SKIP.has(k) && !k.startsWith('ISO3166') && typeof v === 'string').map(([, v]) => v);

  // Which council / county names cover a point (used to work out the ambulance trust area).
  async function areaAt(lat, lng) {
    const url = `${nominatim}/reverse?format=jsonv2&zoom=10&addressdetails=1&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`;
    const buf = await net.cachedFetch(`area:${lat.toFixed(2)},${lng.toFixed(2)}`, url, {
      ttlMs: 90 * DAY, ext: 'json', validate: jsonCheck(null), onEvent,
      limits: { host: 'nominatim', perSecond: 1, burst: 1, retries: 2, timeoutMs: 10000, maxWaitMs: 8000 },
    });
    const j = JSON.parse(buf.toString('utf8')); return j.address ? areasOf(j.address) : [];
  }

  // Addresses are collected cell by cell (about 2 km squares) so the library covers the whole service area evenly
  // instead of bunching wherever addresses happen to be dense. Calls are then spread across the cells the same way.
  const CLAT = 0.02, CLNG = 0.03, CELL_CAP = 12;
  const cellKey = (la, ln) => `${Math.floor(la / CLAT)}:${Math.floor(ln / CLNG)}`;
  let cells = [], tried = {}, gotN = {}, recentCells = [];
  // Call areas follow the player's stations: a circle around each one. With no stations, the region's own circle is used.
  let anchors = [];
  const areaCircles = (rg) => (anchors.length ? anchors : [{ lat: rg.center[0], lng: rg.center[1], r: rg.radiusKm }]);
  const inArea = (la, ln, rg, slack = 1) => areaCircles(rg).some((a) => hav(la, ln, a.lat, a.lng) <= a.r * 1000 * slack);
  function buildCells(rg) {
    cells = []; tried = {}; gotN = {}; recentCells = [];
    const seen = new Set();
    for (const a of areaCircles(rg)) {
      const dLat = a.r / 111.2, dLng = a.r / (111.2 * Math.cos((a.lat * Math.PI) / 180));
      for (let la = Math.floor((a.lat - dLat) / CLAT); la <= Math.floor((a.lat + dLat) / CLAT); la++)
        for (let ln = Math.floor((a.lng - dLng) / CLNG); ln <= Math.floor((a.lng + dLng) / CLNG); ln++) {
          const key = `${la}:${ln}`; if (seen.has(key)) continue;
          if (hav((la + 0.5) * CLAT, (ln + 0.5) * CLNG, a.lat, a.lng) <= a.r * 1000 + 1500) { seen.add(key); cells.push({ key, la: la * CLAT, ln: ln * CLNG }); }
        }
    }
  }
  function setAnchors(list) {
    anchors = (list || []).filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng) && a.r > 0).map((a) => ({ lat: a.lat, lng: a.lng, r: a.r }));
    if (region) buildCells(region);
  }
  async function oneAddress(rg) {
    const cnt = {}; for (const r of lib) { const k = cellKey(r[0], r[1]); cnt[k] = (cnt[k] || 0) + 1; }
    const open = cells.filter((x) => !((tried[x.key] || 0) >= 6 && !(gotN[x.key] || 0)) && (cnt[x.key] || 0) < CELL_CAP);
    if (!open.length) return { idle: true };
    let best = Infinity, pool = [];
    for (const x of open) { const sc = (cnt[x.key] || 0) + (tried[x.key] || 0) * 0.3; if (sc < best) { best = sc; pool = [x]; } else if (sc === best) pool.push(x); }
    const cell = pool[Math.floor(Math.random() * pool.length)];
    const row = await reverse(cell.la + Math.random() * CLAT, cell.ln + Math.random() * CLNG);
    tried[cell.key] = (tried[cell.key] || 0) + 1; diag.sampled++; if (!row) diag.none++;
    if (!row || !inArea(row[0], row[1], rg, 1.15)) return { row: null, cell };
    if (!(await spotOk(row))) { diag.offroad++; return { row: null, cell }; }
    return { row, cell };
  }

  async function fillLoop(rg, tk) {
    while (token === tk) {
      if (lib.filter((r) => inArea(r[0], r[1], rg)).length >= LIB_MAX) { await sleep(60000); continue; }
      try {
        const res = await oneAddress(rg);
        if (token !== tk) return;
        if (res.idle) { await sleep(30000); continue; }
        const row = res.row;
        if (row && accept && !accept(row[6])) { diag.outside++; await sleep(50); continue; }
        if (row && !lib.some((x) => x[2] === row[2] && x[3] === row[3] && x[4] === row[4])) { lib.push(row); gotN[res.cell.key] = (gotN[res.cell.key] || 0) + 1; saveLib(); st.addrFailed = 0; onChange(); }
      } catch (e) { if (e.cancelled) return; st.addrFailed++; st.lastError = e.message; await sleep(Math.min(30000, 3000 * st.addrFailed)); }
      await sleep(lib.filter((r) => inArea(r[0], r[1], rg)).length < LIB_QUICK ? 50 : 5000);
    }
  }

  // Pick a different part of the area each time, then a different address within it.
  function take() {
    const here = region ? lib.filter((r) => inArea(r[0], r[1], region, 1.15)) : lib;
    if (!here.length) return null;
    const by = {}; for (const r of here) (by[cellKey(r[0], r[1])] = by[cellKey(r[0], r[1])] || []).push(r);
    const keys = Object.keys(by);
    let pool = keys.filter((k) => !recentCells.includes(k)); if (!pool.length) pool = keys;
    const k = pool[Math.floor(Math.random() * pool.length)];
    recentCells.push(k); if (recentCells.length > Math.min(5, keys.length - 1)) recentCells.shift();
    const rows = by[k]; let row = rows[Math.floor(Math.random() * rows.length)];
    for (let i = 0; i < 4 && recent.includes(row); i++) row = rows[Math.floor(Math.random() * rows.length)];
    recent.push(row); if (recent.length > 10) recent.shift();
    return { lat: row[0], lng: row[1], areas: row[6] || null, approx: !!row[7], text: [`${pickHouseNumber(row[2])} ${row[3]}`, row[5], row[4]].filter(Boolean).join(', ') };
  }
  async function takeWait(ms) {
    const end = Date.now() + ms;
    for (;;) { const a = take(); if (a) return a; if (Date.now() > end) return null; await sleep(300); }
  }


  // ---------- main roads, for road traffic collisions ----------
  // Points along motorways, A roads and B roads inside the call areas, so collisions happen where they really can.
  const roadSets = {};   // anchor key -> { state, pts: [{ lat, lng, hw, name, ref }] }
  const HW_FAST = /^(motorway|trunk|primary|secondary|tertiary)$/;
  async function loadRoads(a) {
    const key = `${a.lat.toFixed(3)},${a.lng.toFixed(3)},${a.r}`;
    if (roadSets[key]) return;
    const set = roadSets[key] = { state: 'loading', pts: [] };
    const query = `[out:json][timeout:30];way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"](around:${Math.round(a.r * 1000)},${a.lat.toFixed(4)},${a.lng.toFixed(4)});out tags geom;`;
    try {
      const buf = await net.cachedFetch('overpass-r:' + query, overpassUrls, {
        ttlMs: 30 * DAY, ext: 'json', validate: overpassCheck, onEvent: () => {},
        init: { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query) },
        limits: { perSecond: 1, burst: 2, retries: 2, timeoutMs: 40000, start: 0, maxWaitMs: 15000 },
      });
      for (const w of JSON.parse(buf.toString('utf8')).elements || []) {
        const t = w.tags || {}, g = w.geometry || [];
        if (!HW_FAST.test(t.highway || '') || g.length < 2 || !(t.name || t.ref)) continue;
        let acc = 0;
        for (let i = 1; i < g.length; i++) {
          const d = hav(g[i - 1].lat, g[i - 1].lon, g[i].lat, g[i].lon); acc += d;
          if (acc >= 150 || i === 1) { acc = 0; if (inArea(g[i].lat, g[i].lon, region || { center: [a.lat, a.lng], radiusKm: a.r }, 1)) set.pts.push({ lat: g[i].lat, lng: g[i].lon, hw: t.highway, name: t.name || '', ref: t.ref || '' }); }
        }
      }
      set.state = 'ready';
    } catch (e) { set.state = 'failed'; setTimeout(() => { delete roadSets[key]; }, 120000); }
  }
  function ensureRoads() { if (region) for (const a of areaCircles(region)) loadRoads(a); }
  const ROAD_WEIGHTS = {
    major: { motorway: 4, trunk: 3, primary: 3, secondary: 2, tertiary: 1 },
    urban: { primary: 3, secondary: 3, tertiary: 2 },
    bike: { secondary: 3, primary: 3, trunk: 2, motorway: 1, tertiary: 2 },
    rural: { secondary: 3, tertiary: 3, primary: 2, trunk: 2 },
    mixed: { primary: 3, secondary: 3, tertiary: 2, trunk: 1, motorway: 1 },
  };
  /** A point on a real main road. kind says what sort: major (fast roads), urban, bike, rural or mixed. Null until the road data has loaded. */
  function takeRoad(kind) {
    ensureRoads();
    const pts = []; for (const k in roadSets) if (roadSets[k].state === 'ready') pts.push(...roadSets[k].pts);
    if (!pts.length) return null;
    const W = ROAD_WEIGHTS[kind] || ROAD_WEIGHTS.mixed, usable = pts.filter((p) => W[p.hw]);
    if (!usable.length) return null;
    // Pick a road class by weight, then a random point on it.
    const classes = [...new Set(usable.map((p) => p.hw))], total = classes.reduce((a, c) => a + W[c], 0);
    let r = Math.random() * total, hw = classes[0]; for (const c of classes) { r -= W[c]; if (r <= 0) { hw = c; break; } }
    const of = usable.filter((p) => p.hw === hw), p = of[Math.floor(Math.random() * of.length)];
    // Borrow the town and postcode area from the nearest known address.
    let best = null, bd = 1e12; for (const row of lib) { const d = hav(p.lat, p.lng, row[0], row[1]); if (d < bd) { bd = d; best = row; } }
    const nm = p.name && p.ref ? `${p.name} (${p.ref})` : p.name || p.ref;
    const where = best && bd < 3000 ? [best[5], best[4]].filter(Boolean) : [];
    return { lat: p.lat, lng: p.lng, areas: best && bd < 3000 ? best[6] || null : null, approx: false, road: p.hw, text: [nm, ...where].join(', ') };
  }

  // ---------- buildings (hospitals, stations) ----------
  const bFile = (rg) => path.join(dir, `buildings-${rg.id}.json`);
  const bQuery = (b) => { const bb = b.map((n) => n.toFixed(5)).join(','); return `[out:json][timeout:25];(nwr["amenity"="hospital"](${bb});nwr["emergency"="ambulance_station"](${bb});nwr["amenity"="police"](${bb});nwr["amenity"="fire_station"](${bb}););out center tags;`; };
  const overpassCheck = (buf) => {
    let j; try { j = JSON.parse(buf.toString('utf8')); } catch { return 'The map server sent a busy or error page instead of map data'; }
    return Array.isArray(j.elements) ? null : 'The map server reply had no map data in it';
  };
  const count = (b) => b.hospital.length + b.ambulance.length + b.police.length + b.fire.length;

  // Nominatim search is the reliable way to find hospitals and stations; Overpass is the back-up.
  async function nominatimBuildings(rg) {
    const [south, west, north, east] = bboxFromCenter(rg.center[0], rg.center[1], rg.radiusKm);
    const vb = `${west.toFixed(4)},${north.toFixed(4)},${east.toFixed(4)},${south.toFixed(4)}`;
    const kinds = [['hospital', 'hospital', ['hospital']], ['ambulance station', 'ambulance', ['ambulance_station']], ['police station', 'police', ['police']], ['fire station', 'fire', ['fire_station']]];
    const out = EMPTY();
    for (const [q, key, types] of kinds) {
      const url = `${nominatim}/search?format=jsonv2&limit=40&bounded=1&extratags=1&viewbox=${vb}&q=${encodeURIComponent(q)}`;
      const buf = await net.cachedFetch('nom-b:' + url, url, {
        ttlMs: 30 * DAY, ext: 'json', validate: (b) => { try { return Array.isArray(JSON.parse(b.toString('utf8'))) ? null : 'Unexpected reply'; } catch { return 'The address service sent something that was not data'; } }, onEvent,
        limits: { host: 'nominatim', perSecond: 1, burst: 1, retries: 2, timeoutMs: 12000, maxWaitMs: 8000 },
      });
      for (const r of JSON.parse(buf.toString('utf8'))) {
        if (!types.includes(r.type)) continue;
        const la = Number(r.lat), ln = Number(r.lon);
        if (hav(la, ln, rg.center[0], rg.center[1]) > rg.radiusKm * 1000) continue;
        const name = r.name || (r.display_name || '').split(',')[0];
        if (out[key].some((x) => x[2] === name)) continue;
        out[key].push([la, ln, name, r.extratags && r.extratags.emergency === 'yes' ? 1 : 0]);
      }
    }
    return count(out) ? out : null;
  }

  async function fetchBuildings(rg, tk) {
    try { const b = await nominatimBuildings(rg); if (b && token === tk) return b; } catch (e) { if (e.cancelled) return null; st.lastError = e.message; }
    const bbox = bboxFromCenter(rg.center[0], rg.center[1], rg.radiusKm);
    const query = bQuery(bbox);
    for (let attempt = 0; attempt < 6 && token === tk; attempt++) {
      try {
        const buf = await net.cachedFetch('overpass-b:' + query, overpassUrls, {
          ttlMs: 30 * DAY, ext: 'json', validate: overpassCheck, onEvent,
          init: { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query) },
          limits: { perSecond: 1, burst: 2, retries: 2, timeoutMs: 30000, start: attempt, maxWaitMs: 10000 },
        });
        return convertBuildings(JSON.parse(buf.toString('utf8')).elements);
      } catch (e) { if (e.cancelled) return null; st.lastError = e.message; await sleep(Math.min(60000, 5000 * (attempt + 1))); }
    }
    return null;
  }

  async function ensureBuildings(rg, tk) {
    try { const c = JSON.parse(fs.readFileSync(bFile(rg), 'utf8')); if (c && c.buildings && Date.now() - c.savedAt < 30 * DAY) { world.buildings = c.buildings; st.buildings = 'ready'; return true; } } catch {}
    st.buildings = 'loading';
    const b = await fetchBuildings(rg, tk);
    if (token !== tk) return false;
    if (!b) { st.buildings = 'failed'; return false; }
    world.buildings = b; st.buildings = 'ready';
    try { fs.writeFileSync(bFile(rg), JSON.stringify({ savedAt: Date.now(), buildings: b })); } catch {}
    onChange(); return true;
  }

  // ---------- region lifecycle ----------
  let buildingsReady = Promise.resolve(false);
  function start(rg, opts = {}) {
    if (region && region.id === rg.id) return;
    flush();
    region = { id: rg.id, name: rg.name, center: rg.center, radiusKm: rg.radiusKm };
    const tk = ++token; recent = []; lib = []; buildCells(rg); for (const k of Object.keys(diag)) diag[k] = 0;
    try { lib = JSON.parse(fs.readFileSync(libFile(), 'utf8')); } catch {}
    world.id = rg.id; world.buildings = EMPTY(); st.buildings = 'idle'; st.addrFailed = 0; st.lastError = '';
    buildingsReady = ensureBuildings(region, tk);
    if (opts.addresses !== false) fillLoop(region, tk);
  }
  function stop() { flush(); token++; region = null; lib = []; }

  // ---------- connection test ----------
  async function test(rg) {
    const c = rg.center, results = [];
    const run = async (name, fn) => { const t0 = Date.now(); try { const detail = await fn(); results.push({ name, ok: true, ms: Date.now() - t0, detail }); } catch (e) { results.push({ name, ok: false, ms: Date.now() - t0, detail: String(e.message || e) }); } };
    const one = (urls, init) => net.fetchBuffer(urls, init || {}, { retries: 0, timeoutMs: 15000, perSecond: 5, burst: 5 });
    const z = 14, n = 2 ** z, x = Math.floor(((c[1] + 180) / 360) * n), la = (c[0] * Math.PI) / 180, y = Math.floor(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n);
    await run('Map pictures (OpenStreetMap)', async () => { const b = await one(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`); return `${Math.round(b.length / 1024)} KB map tile received`; });
    await run('Addresses (Nominatim)', async () => { const b = await one(`${nominatim}/reverse?format=jsonv2&zoom=18&lat=${c[0]}&lon=${c[1]}`); const j = JSON.parse(b.toString('utf8')); return j.display_name ? j.display_name.split(',').slice(0, 3).join(',') : 'Reply received'; });
    for (const base of osrm) await run(`Routes (${hostOf(base)})`, async () => { const cs = `${coord(c)};${coord([c[0] + 0.01, c[1] + 0.01])}`; const b = await one(`${base}/route/v1/driving/${cs}?overview=false`); const j = JSON.parse(b.toString('utf8')); if (j.code !== 'Ok') throw new Error('Service replied: ' + (j.code || 'unknown')); return `${Math.round(j.routes[0].duration / 60)} min test journey`; });
    const small = bboxFromCenter(c[0], c[1], 1.5), q = bQuery(small);
    await run('Hospitals and stations (Nominatim)', async () => { const b = await one(`${nominatim}/search?format=jsonv2&limit=5&bounded=1&q=hospital&viewbox=${small[1]},${small[2]},${small[3]},${small[0]}`); return `${JSON.parse(b.toString('utf8')).length} found nearby`; });
    for (const u of overpassUrls) await run(`Buildings back-up (${hostOf(u)})`, async () => { const b = await one(u, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) }); const p = overpassCheck(b); if (p) throw new Error(p); return 'Reply received'; });
    return results;
  }

  const status = () => ({ diag: { ...diag, areasTotal: cells.length, areasCovered: new Set(lib.map((r) => cellKey(r[0], r[1]))).size }, on: !!region, addresses: lib.length, buildings: st.buildings, routesOk: st.routesOk, routesFailed: st.routesFailed, lastRouteMs: st.lastRouteMs, server: st.lastServer, lastError: st.lastError, addrFailed: st.addrFailed });
  return { world, start, stop, setAnchors, take, takeRoad, areaAt, placeAddress, setAcceptor: (fn) => { accept = fn; }, takeWait, status, test, osrmRoute, osrmEta, whenBuildings: (ms) => Promise.race([buildingsReady, sleep(ms).then(() => false)]), get active() { return !!region; } };
}

// Routing order: the live road-routing service first (complete, real roads), then any downloaded offline roads,
// then a straight line. Downloaded data can be incomplete, so it is a back-up, not the first choice.
function createLiveRouter(offline, live) {
  const straight = (from, to) => { const t = d2(from, to) / FALLBACK_MS; return { total: t, pts: [from, to], cum: [0, t] }; };
  return {
    get loaded() { return offline.loaded; },
    load: (f) => offline.load(f), unload: () => offline.unload(), terminate: () => offline.terminate(),
    async route(from, to) {
      try { return await live.osrmRoute(from, to); } catch {}
      return offline.loaded ? offline.route(from, to) : straight(from, to);
    },
    async eta(froms, to) { return (await this.etaFull(froms, to)).map((x) => x.sec); },
    // Journey time plus the distance by road (null when unknown).
    async etaFull(froms, to) {
      const r = await live.osrmEta(froms, to);
      const need = r.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
      let off = null;
      if (need.length && offline.loaded) { try { off = await offline.eta(need.map((i) => froms[i]), to); } catch {} }
      return r.map((v, i) => { if (v) return v; const k = need.indexOf(i); return { sec: off && off[k] != null ? off[k] : d2(froms[i], to) / FALLBACK_MS, dist: null }; });
    },
  };
}

module.exports = { createLive, createLiveRouter };
