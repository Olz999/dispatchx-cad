// Road routing engine. Runs in a worker thread so heavy searches never freeze the game.
// Loads a downloaded region (OSM roads), builds a compact graph and answers A* route requests.
const { parentPort } = require('worker_threads');
const fs = require('fs');

// Blue-light speeds in km/h by road class (see regions.js HIGHWAY_CLASS)
const SPEED_KPH = [95, 85, 65, 55, 50, 45, 35, 15];
const MAX_MS = 95 / 3.6;
const OFFROAD_MS = 9;      // m/s for the short hop between an address and the nearest road
const CELL = 0.003;

let G = null;
const rad = Math.PI / 180;
function hav(lat1, lng1, lat2, lng2) {
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(a));
}

function build(data) {
  const ids = Object.keys(data.nodes);
  const n = ids.length;
  const idx = new Map();
  const lat = new Float64Array(n), lng = new Float64Array(n);
  ids.forEach((id, i) => { idx.set(id, i); lat[i] = data.nodes[id][0]; lng[i] = data.nodes[id][1]; });

  const ea = [], eb = [], ec = [];
  for (const [h, o, nodeIds] of data.ways) {
    const ms = SPEED_KPH[h] / 3.6;
    for (let i = 0; i < nodeIds.length - 1; i++) {
      const a = idx.get(String(nodeIds[i])), b = idx.get(String(nodeIds[i + 1]));
      if (a === undefined || b === undefined) continue;
      const t = hav(lat[a], lng[a], lat[b], lng[b]) / ms;
      if (o >= 0) { ea.push(a); eb.push(b); ec.push(t); }     // forward
      if (o <= 0) { ea.push(b); eb.push(a); ec.push(t); }     // reverse
    }
  }
  const m = ea.length;
  const off = new Int32Array(n + 1);
  for (let i = 0; i < m; i++) off[ea[i] + 1]++;
  for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const fill = off.slice(0, n);
  const to = new Int32Array(m), cost = new Float32Array(m);
  for (let i = 0; i < m; i++) { const p = fill[ea[i]]++; to[p] = eb[i]; cost[p] = ec[i]; }

  // Keep only the largest connected piece so every snapped point can reach every other.
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let i = 0; i < m; i++) { const a = find(ea[i]), b = find(eb[i]); if (a !== b) parent[a] = b; }
  const sizes = new Map();
  for (let i = 0; i < n; i++) if (off[i + 1] > off[i]) { const r = find(i); sizes.set(r, (sizes.get(r) || 0) + 1); }
  let best = -1, bestSize = 0;
  for (const [r, s] of sizes) if (s > bestSize) { best = r; bestSize = s; }
  const grid = new Map();
  for (let i = 0; i < n; i++) {
    if (off[i + 1] === off[i] || find(i) !== best) continue;
    const key = Math.floor(lat[i] / CELL) + ',' + Math.floor(lng[i] / CELL);
    let cell = grid.get(key); if (!cell) grid.set(key, cell = []);
    cell.push(i);
  }
  return { n, lat, lng, off, to, cost, grid, stamp: new Int32Array(n), gs: new Float32Array(n), prev: new Int32Array(n), closed: new Uint8Array(n), run: 0, usable: bestSize };
}

function nearest(la, ln) {
  const ci = Math.floor(la / CELL), cj = Math.floor(ln / CELL);
  let best = -1, bd = Infinity, found = -1;
  for (let r = 0; r <= 14; r++) {
    for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const cell = G.grid.get((ci + di) + ',' + (cj + dj));
      if (!cell) continue;
      for (const i of cell) { const d = hav(la, ln, G.lat[i], G.lng[i]); if (d < bd) { bd = d; best = i; } }
    }
    if (best >= 0 && found < 0) found = r;
    if (found >= 0 && r >= found + 1) break;
  }
  return best >= 0 ? { node: best, dist: bd } : null;
}

class Heap {
  constructor() { this.f = []; this.v = []; }
  get size() { return this.f.length; }
  push(f, v) {
    let i = this.f.length; this.f.push(f); this.v.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (this.f[p] <= f) break; this.f[i] = this.f[p]; this.v[i] = this.v[p]; i = p; }
    this.f[i] = f; this.v[i] = v;
  }
  pop() {
    const topV = this.v[0], lf = this.f.pop(), lv = this.v.pop(), n = this.f.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && this.f[c + 1] < this.f[c]) c++;
        if (this.f[c] >= lf) break;
        this.f[i] = this.f[c]; this.v[i] = this.v[c]; i = c;
      }
      this.f[i] = lf; this.v[i] = lv;
    }
    return topV;
  }
}

function astar(s, t) {
  const g = G; g.run++;
  const run = g.run;
  const tl = g.lat[t], tn = g.lng[t];
  const h = (i) => hav(g.lat[i], g.lng[i], tl, tn) / MAX_MS;
  const heap = new Heap();
  g.stamp[s] = run; g.gs[s] = 0; g.prev[s] = -1; g.closed[s] = 0;
  heap.push(h(s), s);
  while (heap.size) {
    const u = heap.pop();
    if (u === t) break;
    if (g.closed[u] === 1) continue;
    g.closed[u] = 1;
    for (let e = g.off[u]; e < g.off[u + 1]; e++) {
      const v = g.to[e], ng = g.gs[u] + g.cost[e];
      if (g.stamp[v] !== run) { g.stamp[v] = run; g.gs[v] = Infinity; g.closed[v] = 0; }
      if (ng < g.gs[v]) { g.gs[v] = ng; g.prev[v] = u; heap.push(ng + h(v), v); }
    }
  }
  if (g.stamp[t] !== run || g.gs[t] === Infinity) return null;
  const nodes = [];
  for (let c = t; c !== -1; c = g.prev[c]) nodes.push(c);
  nodes.reverse();
  return { nodes, secs: g.gs[t] };
}

function route(from, to, withPath) {
  if (!G) return null;
  const a = nearest(from[0], from[1]), b = nearest(to[0], to[1]);
  if (!a || !b) return null;
  const r = a.node === b.node ? { nodes: [a.node], secs: 0 } : astar(a.node, b.node);
  if (!r) return null;
  const total = r.secs + (a.dist + b.dist) / OFFROAD_MS;
  if (!withPath) return { total };
  const pts = [from.slice()], cum = [0];
  let t = a.dist / OFFROAD_MS;
  pts.push([G.lat[r.nodes[0]], G.lng[r.nodes[0]]]); cum.push(t);
  for (let i = 1; i < r.nodes.length; i++) {
    const p = r.nodes[i - 1], q = r.nodes[i];
    let c = hav(G.lat[p], G.lng[p], G.lat[q], G.lng[q]) / (SPEED_KPH[3] / 3.6);
    let bestC = Infinity;
    for (let e = G.off[p]; e < G.off[p + 1]; e++) if (G.to[e] === q && G.cost[e] < bestC) bestC = G.cost[e];
    if (bestC < Infinity) c = bestC;
    t += c; pts.push([G.lat[q], G.lng[q]]); cum.push(t);
  }
  t += b.dist / OFFROAD_MS; pts.push(to.slice()); cum.push(t);
  return { total: t, pts, cum };
}

parentPort.on('message', (msg) => {
  try {
    if (msg.type === 'load') {
      G = build(JSON.parse(fs.readFileSync(msg.file, 'utf8')));
      parentPort.postMessage({ id: msg.id, ok: true, nodes: G.usable });
    } else if (msg.type === 'unload') {
      G = null; parentPort.postMessage({ id: msg.id, ok: true });
    } else if (msg.type === 'route') {
      parentPort.postMessage({ id: msg.id, ok: true, result: route(msg.from, msg.to, true) });
    } else if (msg.type === 'eta') {
      parentPort.postMessage({ id: msg.id, ok: true, result: msg.froms.map((f) => { const r = route(f, msg.to, false); return r ? r.total : null; }) });
    }
  } catch (e) {
    parentPort.postMessage({ id: msg.id, ok: false, error: String((e && e.message) || e) });
  }
});
