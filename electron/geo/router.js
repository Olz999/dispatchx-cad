// Main-process wrapper around the routing worker. Falls back to straight-line travel
// when no road data is loaded, so the game always works.
const { Worker } = require('worker_threads');
const path = require('path');
const { hav } = require('./geo');

const FALLBACK_MS = 11; // m/s including a detour allowance
const d2 = (a, b) => hav(a[0], a[1], b[0], b[1]);

function createRouter() {
  const worker = new Worker(path.join(__dirname, 'router-worker.js'));
  const waiting = new Map();
  let seq = 0, loaded = false;
  worker.on('message', (m) => { const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.ok ? w.resolve(m) : w.reject(new Error(m.error)); } });
  worker.on('error', (e) => { console.error('router worker', e); for (const w of waiting.values()) w.reject(e); waiting.clear(); });
  const call = (msg) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); worker.postMessage({ ...msg, id }); });
  const straight = (from, to) => { const t = d2(from, to) / FALLBACK_MS; return { total: t, pts: [from, to], cum: [0, t] }; };

  return {
    get loaded() { return loaded; },
    async load(file) { const r = await call({ type: 'load', file }); loaded = true; return r.nodes; },
    async unload() { loaded = false; await call({ type: 'unload' }); },
    async route(from, to) {
      if (!loaded) return straight(from, to);
      try { return (await call({ type: 'route', from, to })).result || straight(from, to); } catch { return straight(from, to); }
    },
    async eta(froms, to) {
      if (!loaded) return froms.map((f) => d2(f, to) / FALLBACK_MS);
      try {
        const r = (await call({ type: 'eta', froms, to })).result;
        return r.map((v, i) => (v == null ? d2(froms[i], to) / FALLBACK_MS : v));
      } catch { return froms.map((f) => d2(f, to) / FALLBACK_MS); }
    },
    terminate() { worker.terminate(); },
  };
}
module.exports = { createRouter };
