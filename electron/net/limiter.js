// Shared network layer for every outbound request (tiles, Overpass, Nominatim).
// Goals: never trip a provider's rate limit, never ask for the same thing twice, and never fail on one bad reply.
//  1. Token-bucket limiter per host.
//  2. In-flight de-duplication (ten windows asking for one tile = one request).
//  3. Disk cache with TTL. Only replies that pass validation are saved.
//  4. Retry with exponential backoff, honouring Retry-After. A reply that is not what we asked for
//     (a web page instead of data, a cut-off file) counts as a failed attempt and is retried.
//  5. Mirror failover: each retry moves to the next server in the list.
//  6. Live events (bytes received, waiting, retrying) so the screen can show what is happening.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Token bucket with one shared queue. `lifo` serves the newest request first, which is what map tiles want:
// the tiles for what you are looking at now matter more than the ones for where you were a second ago.
// Waiting requests can be cancelled, so scrolling away from an area frees the queue immediately.
class Limiter {
  constructor({ perSecond = 1, burst = 1, lifo = false } = {}) { this.rate = perSecond; this.cap = burst; this.tokens = burst; this.last = Date.now(); this.lifo = lifo; this.q = []; this.timer = null; }
  _refill() { const now = Date.now(); this.tokens = Math.min(this.cap, this.tokens + ((now - this.last) / 1000) * this.rate); this.last = now; }
  _pump() {
    this.timer = null; this._refill();
    while (this.q.length && this.tokens >= 1) { this.tokens -= 1; const w = this.lifo ? this.q.pop() : this.q.shift(); w.done(); }
    if (this.q.length) this.timer = setTimeout(() => this._pump(), Math.max(5, Math.ceil(((1 - this.tokens) / this.rate) * 1000)));
  }
  take(signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) return reject(abortErr());
      const w = { done: () => { if (signal) signal.removeEventListener('abort', onAbort); resolve(); } };
      const onAbort = () => { const i = this.q.indexOf(w); if (i >= 0) this.q.splice(i, 1); reject(abortErr()); };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      this.q.push(w);
      if (!this.timer) this._pump();
    });
  }
}

const limiters = new Map();
const limiterFor = (host, opts) => { if (!limiters.has(host)) limiters.set(host, new Limiter(opts)); return limiters.get(host); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inflight = new Map();
const abortErr = () => { const e = new Error('Cancelled'); e.name = 'AbortError'; e.cancelled = true; return e; };
const fatalErr = (m) => { const e = new Error(m); e.fatal = true; return e; };

function createNet({ cacheDir, userAgent, fetchImpl, backoffMs = 2000 }) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const fileFor = (key, ext = 'bin') => path.join(cacheDir, crypto.createHash('sha1').update(key).digest('hex') + '.' + ext);

  async function waitFor(ms, { signal, onEvent, reason }) {
    const end = Date.now() + ms;
    for (;;) {
      if (signal && signal.aborted) throw abortErr();
      const left = end - Date.now(); if (left <= 0) return;
      if (onEvent) onEvent({ type: 'wait', ms: left, reason });
      await new Promise((resolve) => {
        const t = setTimeout(resolve, Math.min(1000, left));
        if (signal) signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
      });
    }
  }

  async function readBody(res, onEvent, signal) {
    if (!res.body || !res.body.getReader) { const b = Buffer.from(await res.arrayBuffer()); if (onEvent) onEvent({ type: 'bytes', n: b.length }); return b; }
    const reader = res.body.getReader(); const chunks = [];
    for (;;) {
      if (signal && signal.aborted) { try { reader.cancel(); } catch {} throw abortErr(); }
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(Buffer.from(value));
      if (onEvent) onEvent({ type: 'bytes', n: value.length });
    }
    return Buffer.concat(chunks);
  }

  // Mirrors that just failed are skipped for a while, so we stop hammering a struggling server.
  const cooling = new Map();
  const coolDown = (url, ms) => cooling.set(url, Date.now() + ms);
  const pickUrl = (list, n) => {
    for (let i = 0; i < list.length; i++) { const u = list[(n + i) % list.length]; if ((cooling.get(u) || 0) <= Date.now()) return u; }
    return list[n % list.length];   // everything is cooling: just carry on in rotation
  };

  // Returns a Buffer. `validate(buf)` returns null when the reply is fine, or a short problem description.
  // `timeoutMs` gives up on a server that goes quiet, so one stuck request never freezes the download.
  async function fetchBuffer(urls, init = {}, { host, perSecond, burst, lifo, retries = 4, validate, onEvent, signal, timeoutMs = 0, start = 0, maxWaitMs = 60000 } = {}) {
    const list = Array.isArray(urls) ? urls : [urls];
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal && signal.aborted) throw abortErr();
      const url = pickUrl(list, start + attempt);
      const h = host || new URL(url).host;
      await limiterFor(h, { perSecond, burst, lifo }).take(signal);
      if (onEvent) onEvent({ type: 'request', url, attempt, max: retries + 1 });
      let problem = null, retryAfter = 0, timedOut = false, timer = null;
      const ctl = new AbortController();
      const onAbort = () => ctl.abort();
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      const arm = () => { if (timeoutMs) { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; ctl.abort(); }, timeoutMs); } };
      const ev = onEvent ? (e) => { if (e.type === 'bytes') arm(); onEvent(e); } : null;
      try {
        arm();
        const res = await fetchImpl(url, { ...init, signal: ctl.signal, headers: { 'User-Agent': userAgent, ...(init.headers || {}) } });
        if (res.ok) {
          const buf = await readBody(res, ev, ctl.signal);
          problem = validate ? validate(buf, res) : null;
          if (!problem) { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); return buf; }
        } else {
          retryAfter = Number(res.headers.get('retry-after')) || 0;
          try { await res.arrayBuffer(); } catch {}
          if (res.status >= 400 && res.status < 500 && res.status !== 429 && res.status !== 408) throw fatalErr(`The map server rejected the request (error ${res.status})`);
          problem = res.status === 429 ? 'The map server is limiting how fast we ask' : `The map server had a problem (error ${res.status})`;
        }
      } catch (e) {
        if (signal && signal.aborted) throw abortErr();
        if (e.fatal) throw e;
        problem = problem || (timedOut || e.name === 'AbortError' ? 'The map server took too long to answer' : `Connection problem (${e.message || e})`);
      } finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); }
      coolDown(url, retryAfter ? Math.min(retryAfter, 30) * 1000 : 15000);
      lastErr = new Error(problem);
      if (attempt === retries) break;
      if (onEvent) onEvent({ type: 'problem', problem, attempt, max: retries + 1 });
      // With another mirror to try there is no need to wait long; with only one, back off.
      const others = list.some((u) => u !== url && (cooling.get(u) || 0) <= Date.now());
      const base = Math.min(maxWaitMs, backoffMs * 2 ** attempt);
      const delay = retryAfter ? Math.min(retryAfter * 1000, maxWaitMs) : (others ? Math.min(base, 500) : base) + Math.random() * backoffMs * 0.25;
      await waitFor(delay, { signal, onEvent, reason: problem });
    }
    throw lastErr;
  }

  // Cached + de-duplicated fetch. Returns a Buffer.
  async function cachedFetch(key, urls, { ttlMs, init, limits, ext, validate, onEvent, signal } = {}) {
    const file = fileFor(key, ext);
    let stale = null;
    try {
      const st = fs.statSync(file);
      stale = fs.readFileSync(file);
      if (Date.now() - st.mtimeMs < ttlMs) { if (onEvent) onEvent({ type: 'cache', n: stale.length }); return stale; }
    } catch {}
    if (inflight.has(key)) {
      // Joined another caller's request. If that caller gives up (scrolled away), ask again for ourselves.
      try { return await inflight.get(key); }
      catch (e) { if (e.cancelled && !(signal && signal.aborted)) return cachedFetch(key, urls, { ttlMs, init, limits, ext, validate, onEvent, signal }); throw e; }
    }
    const p = (async () => {
      try {
        const buf = await fetchBuffer(urls, init, { ...limits, validate, onEvent, signal });
        fs.writeFileSync(file, buf);
        return buf;
      } catch (e) {
        if (stale && !validate && !e.cancelled) return stale;   // serve stale rather than fail (tiles)
        throw e;
      } finally { inflight.delete(key); }
    })();
    inflight.set(key, p);
    return p;
  }

  function invalidate(key, ext) { try { fs.unlinkSync(fileFor(key, ext)); } catch {} }

  return { fetchBuffer, cachedFetch, invalidate };
}

module.exports = { createNet, Limiter };
