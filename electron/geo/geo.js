// Small geography helpers shared by the main process.
const rad = Math.PI / 180;

function hav(aLat, aLng, bLat, bLng) {
  const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(x));
}

// [south, west, north, east] around a centre point
function bboxFromCenter(lat, lng, radiusKm) {
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.cos(lat * rad));
  return [lat - dLat, lng - dLng, lat + dLat, lng + dLng];
}

// Split a bounding box into tiles small enough for Overpass to answer quickly.
function splitBbox(b, maxLat = 0.1, maxLng = 0.16) {
  const rows = Math.max(1, Math.ceil((b[2] - b[0]) / maxLat));
  const cols = Math.max(1, Math.ceil((b[3] - b[1]) / maxLng));
  const h = (b[2] - b[0]) / rows, w = (b[3] - b[1]) / cols;
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    out.push([b[0] + r * h, b[1] + c * w, b[0] + (r + 1) * h, b[1] + (c + 1) * w]);
  }
  return out;
}

// Grid index for "what is the nearest thing to this point" lookups.
class PointIndex {
  constructor(cell = 0.004) { this.cell = cell; this.map = new Map(); this.items = []; }
  add(lat, lng, data) {
    const it = { lat, lng, data };
    this.items.push(it);
    const k = Math.floor(lat / this.cell) + ',' + Math.floor(lng / this.cell);
    let c = this.map.get(k); if (!c) this.map.set(k, c = []);
    c.push(it);
  }
  get size() { return this.items.length; }
  nearest(lat, lng, maxRings = 10) {
    const ci = Math.floor(lat / this.cell), cj = Math.floor(lng / this.cell);
    let best = null, bd = Infinity, foundRing = -1;
    for (let r = 0; r <= maxRings; r++) {
      for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const cell = this.map.get((ci + di) + ',' + (cj + dj));
        if (!cell) continue;
        for (const it of cell) { const d = hav(lat, lng, it.lat, it.lng); if (d < bd) { bd = d; best = it; } }
      }
      if (best && foundRing < 0) foundRing = r;
      if (foundRing >= 0 && r >= foundRing + 1) break;
    }
    return best ? { ...best, dist: bd } : null;
  }
  random() { return this.items.length ? this.items[Math.floor(Math.random() * this.items.length)] : null; }
}

// Some OSM addresses list a whole block ("13;14;15;16" or "13-16"). A caller lives at ONE of them, so pick one at random.
function pickHouseNumber(raw) {
  const toks = String(raw).split(/[;,]/).map((t) => t.trim()).filter(Boolean);
  if (!toks.length) return String(raw);
  const t = toks[Math.floor(Math.random() * toks.length)];
  const m = t.match(/^(\d+)\s*[-\u2013]\s*(\d+)$/);
  if (m) { const a = +m[1], b = +m[2]; return b > a && b - a <= 60 ? String(a + Math.floor(Math.random() * (b - a + 1))) : String(a); }
  return t;
}

module.exports = { hav, bboxFromCenter, splitBbox, PointIndex, pickHouseNumber };
