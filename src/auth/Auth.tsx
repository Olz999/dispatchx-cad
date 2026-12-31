import { useEffect, useMemo, useRef, useState } from 'react';
import { accounts, accountRules } from '../accounts';
import { AuthScene } from './AuthScene';
import logoUrl from '../assets/logo.png';
import './auth.css';

export const GUEST_KEY = 'vc-guest-ok';
export const ONBOARD_KEY = 'vc-onboard-pending';
export const onboardPending = () => { try { return localStorage.getItem(ONBOARD_KEY) || ''; } catch { return ''; } };
export const setOnboardPending = (v: string) => { try { v ? localStorage.setItem(ONBOARD_KEY, v) : localStorage.removeItem(ONBOARD_KEY); } catch { /* ignore */ } };
export const wantsGuest = () => { try { return localStorage.getItem(GUEST_KEY) === '1'; } catch { return false; } };
export const setGuest = (on: boolean) => { try { on ? localStorage.setItem(GUEST_KEY, '1') : localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ } };

export const I = {
  mail: <path d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1-4 4-6 8-6s7 2 8 6" /></>,
  id: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.6-1.6 1.7-2.3 3-2.3s2.4.7 3 2.3M14 10h4M14 14h3" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.7M6.3 7.6C3.7 9.5 2 12 2 12s4 7 10 7c1.5 0 2.9-.4 4.1-1M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l3 3M14 9l2 2" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  down: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
};
export const Ic = ({ n }: { n: keyof typeof I }) => <svg className="au-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{I[n]}</svg>;

export function Field(p: { icon: keyof typeof I; label: string; value: string; onChange: (v: string) => void; type?: string; error?: string; ok?: string; hint?: string; auto?: string; right?: React.ReactNode; max?: number; onEnter?: () => void; inputMode?: 'numeric' | 'email' | 'text'; focus?: boolean; mono?: boolean }) {
  const [show, setShow] = useState(false); const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (p.focus) ref.current?.focus(); }, []);
  const pw = p.type === 'password';
  return (
    <label className={'au-f' + (p.error ? ' err' : p.ok ? ' ok' : '')}>
      <span className="au-fl">{p.label}</span>
      <span className="au-box"><Ic n={p.icon} />
        <input ref={ref} className={p.mono ? 'mono' : ''} value={p.value} type={pw && !show ? 'password' : 'text'} placeholder={p.label} autoComplete={p.auto} maxLength={p.max} inputMode={p.inputMode} spellCheck={false}
          onChange={(e) => p.onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') p.onEnter?.(); }} />
        {pw && <button type="button" className="au-eye" tabIndex={-1} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><Ic n={show ? 'eyeOff' : 'eye'} /></button>}
        {p.right}
      </span>
      {p.error ? <span className="au-m e">{p.error}</span> : p.ok ? <span className="au-m g">{p.ok}</span> : p.hint ? <span className="au-m">{p.hint}</span> : null}
    </label>
  );
}

function strength(pw: string) {
  const R = accountRules.password; const rules = [
    { ok: pw.length >= R.min, t: `${R.min}+ characters` }, { ok: /[A-Za-z]/.test(pw), t: 'A letter' }, { ok: /[0-9]/.test(pw), t: 'A number' },
    { ok: /[A-Z]/.test(pw) && /[a-z]/.test(pw), t: 'Upper and lower case' }, { ok: /[^A-Za-z0-9]/.test(pw), t: 'A symbol' },
  ];
  const score = pw.length < R.min ? Math.min(1, rules.filter((r) => r.ok).length) : 1 + rules.slice(1).filter((r) => r.ok).length - (rules[1].ok && rules[2].ok ? 0 : 1) + (pw.length >= 14 ? 1 : 0);
  return { rules, level: Math.max(0, Math.min(4, Math.round(score * 0.8))) , required: rules.slice(0, 3).every((r) => r.ok) };
}

const SLIDES = [
  { k: 'Answer.', h: ['Answer.', 'Triage.', 'Dispatch.'], p: 'Take 999 calls, assess with ECAS and put the right ambulance on the right road.' },
  { k: 'Every second counts', h: ['Every second', 'counts.', 'Save a life.'], p: 'Category 1 calls need a response in minutes. Your decisions decide who gets there in time.' },
  { k: 'Cover the map', h: ['Cover', 'the map.', 'Keep control.'], p: 'Build stations, manage shifts and stand crews by on posts so no area is left uncovered.' },
];

type Mode = 'login' | 'register' | 'forgot';
export default function Auth({ onDone, reduceMotion }: { onDone: () => void; reduceMotion?: boolean }) {
  const [mode, setMode] = useState<Mode>('login');
  const [slide, setSlide] = useState(0);
  useEffect(() => { const t = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 6500); return () => clearInterval(t); }, []);
  const S = SLIDES[slide];
  const go = (m: Mode) => setMode(m);
  return (
    <div className="au">
      <div className="au-left">
        <AuthScene still={!!reduceMotion} />
        <div className="au-shade" />
        <div className="au-brand"><img src={logoUrl} alt="" /><div><b>DispatchX</b><span>CAD</span></div></div>
        <div className="au-copy"><div key={slide}>
          <div className="au-kick">UK Dispatch Simulator</div>
          <h1>{S.h.map((l, i) => <span key={i} style={{ animationDelay: `${i * 0.12}s` }}>{l}</span>)}</h1>
          <div className="au-rule" />
          <p>{S.p}</p>
        </div>
        <div className="au-dots" role="tablist">{SLIDES.map((s, i) => <button key={i} className={i === slide ? 'on' : ''} aria-label={s.k} onClick={() => setSlide(i)} />)}</div></div>
      </div>
      <div className="au-right">
        <div className="au-card">
          {mode === 'login' && <Login onDone={onDone} go={go} />}
          {mode === 'register' && <Register onDone={onDone} go={go} />}
          {mode === 'forgot' && <Forgot onDone={onDone} go={go} />}
        </div>
        <div className="au-foot">DispatchX CAD is a fictional dispatch simulator. It is not affiliated with the NHS or any ambulance trust, and it contains no real patient data.</div>
      </div>
    </div>
  );
}

function Guest({ onDone, label = 'Continue as guest' }: { onDone: () => void; label?: string }) {
  return (<>
    <div className="au-or"><span>Or</span></div>
    <button className="au-ghost" onClick={() => { setGuest(true); onDone(); }}><Ic n="user" />{label}</button>
    <div className="au-note">Guests play on this computer without an account. You can register at any time from Settings.</div>
  </>);
}

function Login({ onDone, go }: { onDone: () => void; go: (m: Mode) => void }) {
  const [id, setId] = useState(''), [pw, setPw] = useState(''), [rem, setRem] = useState(true), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return; if (!id.trim() || !pw) { setErr('Enter your email, username or Operator ID, and your password.'); return; }
    setBusy(true); setErr('');
    const r = await accounts.login(id.trim(), pw, rem); setBusy(false);
    if (!r.ok) { setErr(r.error || 'Sign in failed.'); return; }
    setGuest(false); onDone();
  };
  return (<>
    <h2>Welcome back, operator</h2><p className="au-sub">Sign in to your control room account</p>
    <Field icon="mail" label="Email, username or Operator ID" value={id} onChange={setId} auto="username" onEnter={submit} focus />
    <Field icon="lock" label="Password" type="password" value={pw} onChange={setPw} auto="current-password" onEnter={submit} />
    {err && <div className="au-err" role="alert">{err}</div>}
    <div className="au-row">
      <label className="au-chk"><input type="checkbox" checked={rem} onChange={(e) => setRem(e.target.checked)} /><i><Ic n="check" /></i>Remember me</label>
      <button className="au-link" onClick={() => go('forgot')}>Forgot password?</button>
    </div>
    <button className="au-go" disabled={busy} onClick={submit}>{busy ? 'Signing in…' : <>Log in <Ic n="arrow" /></>}</button>
    <Guest onDone={onDone} />
    <div className="au-swap">New to the control room? <button className="au-link" onClick={() => go('register')}>Register</button></div>
  </>);
}

function Register({ onDone, go }: { onDone: () => void; go: (m: Mode) => void }) {
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ email: '', password: '', confirm: '', displayName: '', username: '', operatorId: '' });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [avail, setAvail] = useState<Record<string, boolean>>({});
  const [terms, setTerms] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [key, setKey] = useState(''), [saved, setSaved] = useState(false), [copied, setCopied] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((o) => ({ ...o, [k]: k === 'username' ? v.toLowerCase().replace(/\s/g, '') : k === 'operatorId' ? v.replace(/\D/g, '') : v })); setErr(''); };
  const touch = (...k: string[]) => setTouched((t) => { const n = { ...t }; k.forEach((x) => n[x] = true); return n; });
  useEffect(() => { accounts.suggestOperatorId().then((v) => v && setF((o) => o.operatorId ? o : { ...o, operatorId: v })); }, []);
  // Live availability for the unique fields.
  useEffect(() => {
    const t = setTimeout(async () => {
      const q: any = {}; if (!accounts.validate(f, ['email']).email) q.email = f.email.trim(); if (!accounts.validate(f, ['username']).username) q.username = f.username; if (!accounts.validate(f, ['operatorId']).operatorId && f.operatorId) q.operatorId = f.operatorId;
      if (Object.keys(q).length) setAvail(await accounts.available(q)); }, 300);
    return () => clearTimeout(t);
  }, [f.email, f.username, f.operatorId]);
  const st = useMemo(() => strength(f.password), [f.password]);
  const v1 = accounts.validate(f, ['email', 'password']); if (f.confirm !== f.password) (v1 as any).confirm = f.confirm ? 'The passwords do not match.' : 'Confirm your password.';
  const v2 = accounts.validate(f, ['displayName', 'username', 'operatorId']); if (!f.operatorId) v2.operatorId = 'Enter an Operator ID.';
  const taken = (k: string) => avail[k] === false;
  const e = (v: Record<string, string>, k: string, extra?: string) => touched[k] ? (v[k] || extra || '') : '';
  const next1 = () => { touch('email', 'password', 'confirm'); if (Object.keys(v1).length || taken('email')) return; setStep(2); };
  const submit = async () => {
    touch('displayName', 'username', 'operatorId'); if (Object.keys(v2).length || taken('username') || taken('operatorId')) return;
    if (!terms) { setErr('Please tick the box to continue.'); return; }
    setBusy(true); setErr('');
    const r = await accounts.register({ email: f.email.trim(), password: f.password, username: f.username, displayName: f.displayName.trim(), operatorId: f.operatorId }, { signIn: false });
    setBusy(false);
    if (!r.ok) { const m = r.errors || {}; setErr(r.error || Object.values(m)[0] || 'Could not create the account.'); if (m.email || m.password) setStep(1); return; }
    setKey(r.recoveryKey || ''); setStep(3);
  };
  const finish = async () => { setBusy(true); const r = await accounts.login(f.email.trim(), f.password, true); setBusy(false); if (!r.ok) { setErr(r.error || 'Sign in failed.'); return; } setGuest(false); setOnboardPending(r.account?.id || 'new'); onDone(); };
  const copy = async () => { try { await navigator.clipboard.writeText(key); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ } };
  const download = () => {
    const txt = `DispatchX CAD recovery key\r\nOperator: ${f.displayName} (${f.username}, ${f.operatorId})\r\n\r\n${key}\r\n\r\nKeep this safe. It is the only way to reset your password. This is a fictional simulation account.\r\n`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); a.download = 'DispatchX-CAD-recovery-key.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (<>
    {step < 3 && <div className="au-steps">{['Sign-in details', 'Your operator profile'].map((t, i) => <div key={t} className={step === i + 1 ? 'on' : step > i + 1 ? 'done' : ''}><i>{step > i + 1 ? <Ic n="check" /> : i + 1}</i><span>{t}</span></div>)}</div>}
    {step === 1 && <>
      <h2>Create your operator account</h2><p className="au-sub">Your email and password keep your progress safe</p>
      <Field icon="mail" label="Email address" value={f.email} onChange={set('email')} auto="email" inputMode="email" error={e(v1, 'email', taken('email') ? 'An account with this email already exists.' : '')} ok={!v1.email && avail.email ? 'Looks good' : ''} onEnter={next1} focus />
      <Field icon="lock" label="Password" type="password" value={f.password} onChange={(v) => { set('password')(v); touch('password'); }} auto="new-password" error={e(v1, 'password')} onEnter={next1} />
      <div className="au-meter" aria-hidden="true"><div className={'l' + st.level}><i /><i /><i /><i /></div><span>{f.password ? ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'][st.level] : 'Choose a strong password'}</span></div>
      <div className="au-rules">{st.rules.map((r) => <span key={r.t} className={r.ok ? 'ok' : ''}><Ic n="check" />{r.t}</span>)}</div>
      <Field icon="lock" label="Confirm password" type="password" value={f.confirm} onChange={(v) => { set('confirm')(v); touch('confirm'); }} auto="new-password" error={e(v1, 'confirm')} ok={f.confirm && f.confirm === f.password ? 'Passwords match' : ''} onEnter={next1} />
      <button className="au-go" onClick={next1}>Continue <Ic n="arrow" /></button>
      <div className="au-swap">Already registered? <button className="au-link" onClick={() => go('login')}>Log in</button></div>
    </>}
    {step === 2 && <>
      <h2>Your operator profile</h2><p className="au-sub">This is how you appear in the control room</p>
      <Field icon="user" label="Display name" value={f.displayName} onChange={set('displayName')} max={accountRules.displayName.max} error={e(v2, 'displayName')} hint="Shown on calls, incidents and logs" auto="name" onEnter={submit} focus />
      <div className="au-two">
        <Field icon="user" label="Username" value={f.username} onChange={set('username')} max={accountRules.username.max} error={e(v2, 'username', taken('username') ? 'That username is taken.' : '')} ok={!v2.username && avail.username ? 'Available' : ''} auto="username" onEnter={submit} />
        <Field icon="id" label="Operator ID" value={f.operatorId} onChange={set('operatorId')} max={accountRules.operatorId.max} inputMode="numeric" mono error={e(v2, 'operatorId', taken('operatorId') ? 'That Operator ID is taken.' : '')} ok={!v2.operatorId && avail.operatorId ? 'Available' : ''} onEnter={submit}
          right={<button type="button" className="au-mini" onClick={async () => { const v = await accounts.suggestOperatorId(); if (v) set('operatorId')(v); }}>New</button>} />
      </div>
      <label className="au-chk wrap"><input type="checkbox" checked={terms} onChange={(e2) => { setTerms(e2.target.checked); setErr(''); }} /><i><Ic n="check" /></i><span>I understand DispatchX CAD is a fictional simulation and my account is stored on this computer.</span></label>
      {err && <div className="au-err" role="alert">{err}</div>}
      <div className="au-btns"><button className="au-back" onClick={() => setStep(1)}><Ic n="back" />Back</button><button className="au-go" disabled={busy} onClick={submit}>{busy ? 'Creating…' : <>Create account <Ic n="arrow" /></>}</button></div>
    </>}
    {step === 3 && <>
      <div className="au-badge"><Ic n="shield" /></div>
      <h2>Account created</h2><p className="au-sub">Save your recovery key. It is shown only once and is the only way to reset your password, because DispatchX CAD does not send emails.</p>
      <div className="au-key" aria-label="Recovery key"><code>{key}</code></div>
      <div className="au-btns tight"><button className="au-ghost sm" onClick={copy}><Ic n={copied ? 'check' : 'copy'} />{copied ? 'Copied' : 'Copy'}</button><button className="au-ghost sm" onClick={download}><Ic n="down" />Download</button></div>
      <label className="au-chk wrap"><input type="checkbox" checked={saved} onChange={(e2) => setSaved(e2.target.checked)} /><i><Ic n="check" /></i><span>I have stored my recovery key somewhere safe.</span></label>
      {err && <div className="au-err" role="alert">{err}</div>}
      <button className="au-go" disabled={!saved || busy} onClick={finish}>{busy ? 'Signing in…' : <>Enter the control room <Ic n="arrow" /></>}</button>
    </>}
  </>);
}

function Forgot({ onDone, go }: { onDone: () => void; go: (m: Mode) => void }) {
  const [f, setF] = useState({ id: '', key: '', pw: '', pw2: '' }); const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [newKey, setNewKey] = useState(''), [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => { setF((o) => ({ ...o, [k]: k === 'key' ? v.toUpperCase() : v })); setErr(''); };
  const submit = async () => {
    if (!f.id.trim() || !f.key.trim()) { setErr('Enter your email, username or Operator ID, and your recovery key.'); return; }
    const pe = accounts.validate({ password: f.pw }, ['password']).password; if (pe) { setErr(pe); return; } if (f.pw !== f.pw2) { setErr('The passwords do not match.'); return; }
    setBusy(true); const r = await accounts.resetPassword(f.id.trim(), f.key.trim(), f.pw); setBusy(false);
    if (!r.ok) { setErr(r.error || 'Could not reset the password.'); return; } setNewKey(r.recoveryKey || '');
  };
  if (newKey) return (<>
    <div className="au-badge"><Ic n="shield" /></div><h2>Password updated</h2><p className="au-sub">Your old recovery key no longer works. Save this new one.</p>
    <div className="au-key"><code>{newKey}</code></div>
    <label className="au-chk wrap"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /><i><Ic n="check" /></i><span>I have stored my new recovery key.</span></label>
    <button className="au-go" disabled={!saved} onClick={async () => { const r = await accounts.login(f.id.trim(), f.pw, true); if (r.ok) { setGuest(false); onDone(); } else go('login'); }}>Log in <Ic n="arrow" /></button>
  </>);
  return (<>
    <button className="au-back top" onClick={() => go('login')}><Ic n="back" />Back to log in</button>
    <h2>Reset your password</h2><p className="au-sub">Use the recovery key you saved when you registered</p>
    <Field icon="user" label="Email, username or Operator ID" value={f.id} onChange={set('id')} focus />
    <Field icon="key" label="Recovery key" value={f.key} onChange={set('key')} max={19} mono hint="Looks like XXXX-XXXX-XXXX-XXXX" />
    <Field icon="lock" label="New password" type="password" value={f.pw} onChange={set('pw')} auto="new-password" />
    <Field icon="lock" label="Confirm new password" type="password" value={f.pw2} onChange={set('pw2')} auto="new-password" onEnter={submit} />
    {err && <div className="au-err" role="alert">{err}</div>}
    <button className="au-go" disabled={busy} onClick={submit}>{busy ? 'Resetting…' : <>Reset password <Ic n="arrow" /></>}</button>
  </>);
}
