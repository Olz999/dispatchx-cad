'use strict';
// User accounts (framework). Local to this computer for now; the shape is what the register/login/onboarding
// pages and, later, a server will use. Every account has: email, password, operator ID, username, display name.
// Passwords are never stored: only a salted scrypt hash. Nothing here is sent anywhere.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const RULES = require('../src/shared/account-rules.json');

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const scrypt = (pw, salt, o) => new Promise((res, rej) => crypto.scrypt(pw, salt, o.keylen, { N: o.N, r: o.r, p: o.p }, (e, k) => (e ? rej(e) : res(k))));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const normEmail = (e) => String(e || '').trim().toLowerCase();
const normUser = (u) => String(u || '').trim().toLowerCase();
const normOp = (o) => String(o == null ? '' : o).trim();
const KEYCHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newKey = () => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => KEYCHARS[crypto.randomInt(KEYCHARS.length)]).join('')).join('-');
const normKey = (k) => String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normName = (n) => String(n || '').trim().replace(/\s+/g, ' ');

/** Field checks shared by register and profile edits. Returns { field: message } for every problem. */
function validate(f, only) {
  const e = {}, want = (k) => !only || only.includes(k);
  if (want('email')) { const v = normEmail(f.email); if (!v) e.email = 'Enter your email address.'; else if (v.length > RULES.email.max || !EMAIL_RE.test(v)) e.email = 'Enter a valid email address.'; }
  if (want('password')) {
    const v = String(f.password || '');
    if (v.length < RULES.password.min) e.password = `Use at least ${RULES.password.min} characters.`;
    else if (v.length > RULES.password.max) e.password = `Use ${RULES.password.max} characters or fewer.`;
    else if (RULES.password.needLetter && !/[A-Za-z]/.test(v)) e.password = 'Include at least one letter.';
    else if (RULES.password.needNumber && !/[0-9]/.test(v)) e.password = 'Include at least one number.';
  }
  if (want('operatorId')) { const v = normOp(f.operatorId), r = RULES.operatorId; if (!new RegExp(r.pattern).test(v) || v.length < r.min || v.length > r.max) e.operatorId = `Operator ID: ${r.hint}.`; }
  if (want('username')) { const v = normUser(f.username), r = RULES.username; if (v.length < r.min || v.length > r.max || !new RegExp(r.pattern).test(v)) e.username = `Username: ${r.hint}.`; }
  if (want('displayName')) { const v = normName(f.displayName), r = RULES.displayName; if (v.length < r.min) e.displayName = 'Enter a display name.'; else if (v.length > r.max) e.displayName = `Use ${r.max} characters or fewer.`; }
  return e;
}

/** What the UI may see of an account. Never the hash. */
const publicView = (a) => a && ({ id: a.id, email: a.email, operatorId: a.operatorId, username: a.username, displayName: a.displayName, createdAt: a.createdAt, lastLoginAt: a.lastLoginAt || 0, emailVerified: !!a.emailVerified, role: a.role || 'player', hasRecovery: !!a.recovery });

function createAccounts({ file, onChange } = {}) {
  let db = { version: 1, accounts: [], session: null };
  let current = null;       // id of the signed-in account
  const fails = new Map();  // identifier -> { n, until }

  const load = () => { try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (d && Array.isArray(d.accounts)) db = { version: 1, accounts: d.accounts, session: d.session || null }; } catch { /* first run */ } };
  const save = () => { const tmp = file + '.tmp'; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, file); };
  const changed = () => { if (onChange) onChange(api.current()); };
  const by = { email: (v) => db.accounts.find((a) => a.email === normEmail(v)), username: (v) => db.accounts.find((a) => a.username === normUser(v)), op: (v) => db.accounts.find((a) => a.operatorId === normOp(v)), id: (v) => db.accounts.find((a) => a.id === v) };
  const hash = async (pw) => { const salt = crypto.randomBytes(16); const h = await scrypt(String(pw), salt, SCRYPT); return { algo: 'scrypt', ...SCRYPT, salt: salt.toString('hex'), hash: h.toString('hex') }; };
  const verify = async (pw, rec) => { const h = await scrypt(String(pw), Buffer.from(rec.salt, 'hex'), rec); const b = Buffer.from(rec.hash, 'hex'); return b.length === h.length && crypto.timingSafeEqual(b, h); };
  const freeOperatorId = () => { for (let i = 0; i < 200; i++) { const v = String(1000 + crypto.randomInt(9000)); if (!by.op(v)) return v; } return String(Date.now()).slice(-8); };
  const locked = (key) => { const f = fails.get(key); return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0; };
  const miss = (key) => { const f = fails.get(key) || { n: 0, until: 0 }; f.n++; if (f.n >= RULES.lockout.failures) { f.until = Date.now() + RULES.lockout.seconds * 1000; f.n = 0; } fails.set(key, f); };

  const api = {
    rules: () => RULES,
    load() { load(); const s = db.session; if (s && s.remember && by.id(s.accountId)) current = s.accountId; return api.current(); },
    count: () => db.accounts.length,
    current: () => publicView(by.id(current)) || null,
    validate,
    /** Is this email / username / operator ID free? For live checks on the register page. */
    available(f = {}) {
      const o = {};
      if (f.email != null) o.email = !by.email(f.email);
      if (f.username != null) o.username = !by.username(f.username);
      if (f.operatorId != null) o.operatorId = !by.op(f.operatorId);
      return o;
    },
    suggestOperatorId: freeOperatorId,

    async register(f = {}, { signIn = true, remember = true } = {}) {
      const input = { ...f, operatorId: f.operatorId ? f.operatorId : freeOperatorId() };
      const errors = validate(input);
      if (!errors.email && by.email(input.email)) errors.email = 'An account with that email already exists.';
      if (!errors.username && by.username(input.username)) errors.username = 'That username is taken.';
      if (!errors.operatorId && by.op(input.operatorId)) errors.operatorId = 'That Operator ID is taken.';
      if (Object.keys(errors).length) return { ok: false, errors, error: Object.values(errors)[0] };
      const recoveryKey = newKey();
      const acc = { id: crypto.randomUUID(), recovery: await hash(normKey(recoveryKey)), email: normEmail(input.email), passwordHash: await hash(input.password), operatorId: normOp(input.operatorId), username: normUser(input.username), displayName: normName(input.displayName), createdAt: Date.now(), lastLoginAt: signIn ? Date.now() : 0, emailVerified: false, role: 'player' };
      db.accounts.push(acc);
      if (signIn) { current = acc.id; db.session = { accountId: acc.id, remember: !!remember }; }
      save(); changed(); return { ok: true, account: publicView(acc), recoveryKey };
    },

    /** identifier is an email address or a username. */
    async login({ identifier, password, remember = true } = {}) {
      const key = normEmail(identifier), wait = locked(key);
      if (wait) return { ok: false, error: `Too many attempts. Try again in ${wait} seconds.` };
      const acc = by.email(identifier) || by.username(identifier);
      const good = acc ? await verify(password, acc.passwordHash) : (await scrypt(String(password || ''), crypto.randomBytes(16), SCRYPT), false);   // same cost either way
      if (!good) { miss(key); return { ok: false, error: 'That email, username or password is not right.' }; }
      fails.delete(key); acc.lastLoginAt = Date.now(); current = acc.id; db.session = { accountId: acc.id, remember: !!remember };
      save(); changed(); return { ok: true, account: publicView(acc) };
    },

    /** Forgotten password: the account's recovery key (shown once at registration) proves it is yours. Gives a fresh key back. */
    async resetPassword({ identifier, recoveryKey, newPassword } = {}) {
      const key = 'reset:' + normEmail(identifier), wait = locked(key);
      if (wait) return { ok: false, error: `Too many attempts. Try again in ${wait} seconds.` };
      const acc = by.email(identifier) || by.username(identifier);
      const good = acc && acc.recovery ? await verify(normKey(recoveryKey), acc.recovery) : (await scrypt('x', crypto.randomBytes(16), SCRYPT), false);
      if (!good) { miss(key); return { ok: false, error: 'That account or recovery key is not right.' }; }
      const errors = validate({ password: newPassword }, ['password']); if (errors.password) return { ok: false, errors: { newPassword: errors.password }, error: errors.password };
      fails.delete(key); fails.delete(normEmail(identifier));
      const fresh = newKey(); acc.passwordHash = await hash(newPassword); acc.recovery = await hash(normKey(fresh)); save();
      return { ok: true, recoveryKey: fresh };
    },

    /** A new recovery key for the signed-in account (the old one stops working). */
    async newRecoveryKey({ password } = {}) {
      const acc = by.id(current); if (!acc) return { ok: false, error: 'Sign in first.' };
      if (!(await verify(password, acc.passwordHash))) return { ok: false, error: 'Your password is not right.' };
      const fresh = newKey(); acc.recovery = await hash(normKey(fresh)); save(); changed(); return { ok: true, recoveryKey: fresh };
    },

    logout() { current = null; db.session = null; save(); changed(); return { ok: true }; },

    updateProfile(f = {}) {
      const acc = by.id(current); if (!acc) return { ok: false, error: 'Sign in first.' };
      const keys = ['displayName', 'username', 'operatorId'].filter((k) => f[k] !== undefined);
      const errors = validate(f, keys);
      if (f.username !== undefined && !errors.username) { const o = by.username(f.username); if (o && o !== acc) errors.username = 'That username is taken.'; }
      if (f.operatorId !== undefined && !errors.operatorId) { const o = by.op(f.operatorId); if (o && o !== acc) errors.operatorId = 'That Operator ID is taken.'; }
      if (Object.keys(errors).length) return { ok: false, errors, error: Object.values(errors)[0] };
      if (f.displayName !== undefined) acc.displayName = normName(f.displayName);
      if (f.username !== undefined) acc.username = normUser(f.username);
      if (f.operatorId !== undefined) acc.operatorId = normOp(f.operatorId);
      save(); changed(); return { ok: true, account: publicView(acc) };
    },

    async changePassword({ password, newPassword } = {}) {
      const acc = by.id(current); if (!acc) return { ok: false, error: 'Sign in first.' };
      if (!(await verify(password, acc.passwordHash))) return { ok: false, error: 'Your current password is not right.' };
      const errors = validate({ password: newPassword }, ['password']); if (errors.password) return { ok: false, errors: { newPassword: errors.password }, error: errors.password };
      acc.passwordHash = await hash(newPassword); save(); return { ok: true };
    },

    async changeEmail({ password, email } = {}) {
      const acc = by.id(current); if (!acc) return { ok: false, error: 'Sign in first.' };
      if (!(await verify(password, acc.passwordHash))) return { ok: false, error: 'Your password is not right.' };
      const errors = validate({ email }, ['email']); if (!errors.email) { const o = by.email(email); if (o && o !== acc) errors.email = 'An account with that email already exists.'; }
      if (errors.email) return { ok: false, errors, error: errors.email };
      acc.email = normEmail(email); acc.emailVerified = false; save(); changed(); return { ok: true, account: publicView(acc) };
    },

    async deleteAccount({ password } = {}) {
      const acc = by.id(current); if (!acc) return { ok: false, error: 'Sign in first.' };
      if (!(await verify(password, acc.passwordHash))) return { ok: false, error: 'Your password is not right.' };
      db.accounts = db.accounts.filter((a) => a !== acc); current = null; db.session = null; save(); changed(); return { ok: true };
    },
  };
  return api;
}

module.exports = { createAccounts, validate, RULES };
