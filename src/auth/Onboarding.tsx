import { useRef, useState } from 'react';
import { act } from '../store';
import { COLOURS, COLOUR_ORDER, LAYOUTS } from '../themes';
import { shrinkImage } from '../pages/SettingsUser';
import { Ic } from './Auth';
import Practice from './Practice';
import logoUrl from '../assets/logo.png';
import './auth.css';
import './flow.css';

const STEPS = [
  { id: 'welcome', t: 'Welcome' }, { id: 'profile', t: 'Your profile' }, { id: 'prefs', t: 'Preferences' },
  { id: 'practice', t: 'Practice call' }, { id: 'tour', t: 'How it works' }, { id: 'done', t: 'Ready' },
];
const ROLES = [['Call Taker', 'Call Taker', 'Answer 999 calls and triage with ECAS.'], ['Dispatcher', 'Dispatcher', 'Allocate and manage the crews.'], ['Call Taker and Dispatcher', 'Both', 'The full control room.']];
const EXP = [['new', 'New to CAD', 'I have never used a dispatch system.'], ['some', 'Some experience', 'I know the basics of emergency calls.'], ['experienced', 'Experienced', 'I have worked in a control room.']];

type Tip = { h: string; p: string; v: React.ReactNode };
const mins = (s: number) => s >= 3600 ? `${s / 3600} hr` : `${Math.round(s / 60)} min`;
const tourSlides = (g: any): Tip[] => {
  const T = g.rules?.targets || { 1: 420, 2: 1080, 3: 7200, 4: 10800 };
  return [
    { h: 'Your control room', p: 'Calls arrive on Call Taking. Each one becomes an incident on the Incident Stacks. You allocate resources to incidents, then follow them on the Map, Resources and Dashboard pages.',
      v: <div className="tr-flow">{['999 call', 'ECAS triage', 'Incident', 'Allocate', 'On scene', 'Hospital'].map((t, i, a) => <span key={t}><b>{t}</b>{i < a.length - 1 && <i>→</i>}</span>)}</div> },
    { h: 'Categories and targets', p: 'ECAS gives every call a category. Each has a target for the first vehicle to arrive, measured from when the incident is created. Missing targets costs you.',
      v: <div className="tr-cats">{[1, 2, 3, 4].map((n) => <div key={n} className={'c' + n}><b>C{n}</b><span>{mins(T[n] || 0)}</span></div>)}</div> },
    { h: 'What the vehicle statuses mean', p: 'A vehicle moves through a set order of statuses. You control some of them, and the crew does the rest. Keep available vehicles where you will need them.',
      v: <div className="tr-st">{['AVAILABLE', 'ALLOCATED', 'MOBILE', 'AT SCENE', 'TRANSPORTING', 'AT HOSPITAL', 'HANDOVER', 'CLEAR'].map((s) => <span key={s} className={'stchip ' + s.replace(' ', '-')}>{s}</span>)}</div> },
    { h: 'Cover the map', p: 'The System Status Plan (SSP) shows demand and where vehicles should wait. Send idle crews to posts so no area is left uncovered when the next call arrives.',
      v: <div className="tr-ssp"><div><i style={{ width: '82%' }} /><span>North</span></div><div><i style={{ width: '45%' }} /><span>Central</span></div><div><i style={{ width: '63%' }} /><span>South</span></div></div> },
    { h: 'Hospitals and handover', p: 'Choose a hospital that suits the patient. Busy hospitals delay handover, and vehicles cannot clear until the patient is handed over, so watch the load.',
      v: <div className="tr-h"><span className="dhospbadge">H</span><div><b>Handover queue</b><span>Crews wait until a bay is free</span></div></div> },
    { h: 'Shifts, credits and the shop', p: 'Handling calls and meeting targets earns credits. Spend them in the Shop on vehicles and stations. When shifts are on, crews finish at the end of their shift unless you extend it.',
      v: <div className="tr-cr"><b>◎ 1,250</b><span>credits</span><i>+ call handled</i><i>+ target met</i></div> },
    { h: 'Let the system help', p: 'Auto Call Taking sends calls in already triaged, so you only dispatch. C1 Auto Allocation sends the nearest suitable vehicle to a new Category 1 call. Both can be changed in Settings at any time.',
      v: <div className="tr-auto"><span>Auto Call Taking</span><span>C1 Auto Allocation</span><span>Peaks and surges</span></div> },
  ];
};

export default function Onboarding({ g, acct, replay, onDone }: { g: any; acct: any; replay?: boolean; onDone: (skipped: boolean) => void }) {
  const [i, setI] = useState(0); const [tip, setTip] = useState(0);
  const o = g.operator, s = g.settings;
  const [name, setName] = useState(o.name || ''); const [avatar, setAvatar] = useState<string>(o.avatar || '');
  const [role, setRole] = useState(o.role || 'Call Taker and Dispatcher'); const [exp, setExp] = useState(o.experience || 'new');
  const [autoTaking, setAutoTaking] = useState(!!g.calls?.autoTaking); const [sound, setSound] = useState(s.notifications?.sounds?.enabled !== false);
  const [tf, setTf] = useState(s.timeFormat || '24h'); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [practised, setPractised] = useState(-1);
  const file = useRef<HTMLInputElement>(null);
  const step = STEPS[i].id, slides = tourSlides(g);
  const set = (patch: any) => act({ type: 'SETTINGS_SET', patch });
  const nameErr = !acct && !name.trim() ? 'Enter a display name.' : '';

  const saveProfile = async () => {
    const patch: any = { type: 'OPERATOR_SET', role, experience: exp, avatar }; if (!acct && name.trim() && name.trim() !== o.name) patch.name = name.trim();
    const r = await act(patch); if (!r?.ok) { setErr(r?.error || 'Could not save your profile.'); return false; } return true;
  };
  const savePrefs = async () => {
    await set({ timeFormat: tf, notifications: { sounds: { enabled: sound } } });
    if (autoTaking !== !!g.calls?.autoTaking) await act({ type: 'CALL_CONFIG_SET', patch: { autoTaking } });
  };
  const next = async () => {
    setErr('');
    if (step === 'profile') { if (nameErr) { setErr(nameErr); return; } if (!(await saveProfile())) return; }
    if (step === 'prefs') await savePrefs();
    setI(i + 1);
  };
  const finish = async (skipped: boolean) => { setBusy(true); await act({ type: 'ONBOARDING_DONE', skipped }); onDone(skipped); };
  const pic = async (f?: File) => { if (!f) return; try { setAvatar(await shrinkImage(f)); setErr(''); } catch { setErr('That image could not be read.'); } };

  return (
    <div className="ob">
      <aside className="ob-side">
        <div className="so-brand"><img src={logoUrl} alt="" /><div><b>DispatchX</b><span>CAD</span></div></div>
        <div className="ob-steps">{STEPS.map((x, k) => <div key={x.id} className={k === i ? 'on' : k < i ? 'done' : ''}><i>{k < i ? <Ic n="check" /> : k + 1}</i><span>{x.t}</span></div>)}</div>
        <div className="ob-note">{replay ? 'Replaying the tutorial. Your answers are already filled in.' : 'About 5 minutes. You can skip any part and replay it later from Settings.'}</div>
      </aside>
      <main className="ob-main">
        <div className="ob-card" key={step}>
          {step === 'welcome' && <>
            <div className="ob-hero"><img src={logoUrl} alt="" /></div>
            <h1>Join UK Dispatch Control Room</h1>
            <p className="ob-lead">{acct ? `Welcome, ${acct.displayName}. ` : ''}You are about to start in the control room, beginning with the ambulance service. You will take 999 calls, work out how urgent they are with ECAS, and send the right crews, against the clock.</p>
            <div className="ob-points"><div><b>Set up</b><span>Your profile and how you like the game to look and work.</span></div><div><b>Practise</b><span>Take one guided call from ring to dispatch.</span></div><div><b>Learn</b><span>A quick tour of statuses, targets, cover and credits.</span></div></div>
          </>}
          {step === 'profile' && <>
            <h1>Your profile</h1><p className="ob-lead">This is how you appear in the control room.</p>
            <div className="ob-prof">
              <button className="ob-av" onClick={() => file.current?.click()} title="Choose a profile picture">{avatar ? <img src={avatar} alt="" /> : <Ic n="user" />}<span>{avatar ? 'Change' : 'Add photo'}</span></button>
              <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pic(e.target.files?.[0]); e.target.value = ''; }} />
              <div className="ob-id"><label>Display name{acct ? ' (from your account)' : ''}<input value={name} disabled={!!acct} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
                <div className="ob-kv"><span>Operator ID</span><b className="mono">{o.id}</b></div>{avatar && <button className="au-link" onClick={() => setAvatar('')}>Remove photo</button>}</div>
            </div>
            <h3>What would you like to do?</h3>
            <div className="ob-cards three">{ROLES.map(([id, t, d]) => <button key={id} className={role === id ? 'on' : ''} onClick={() => setRole(id)}><b>{t}</b><span>{d}</span></button>)}</div>
            <h3>How much experience do you have?</h3>
            <div className="ob-cards three">{EXP.map(([id, t, d]) => <button key={id} className={exp === id ? 'on' : ''} onClick={() => setExp(id)}><b>{t}</b><span>{d}</span></button>)}</div>
          </>}
          {step === 'prefs' && <>
            <h1>Preferences</h1><p className="ob-lead">Everything here can be changed later in Settings.</p>
            <h3>Colour theme</h3>
            <div className="ob-themes">{COLOUR_ORDER.map((id) => { const P = COLOURS[id]; return <button key={id} className={(s.colour || 'dispatch-dark') === id ? 'on' : ''} onClick={() => set({ colour: id })}><span style={{ background: P.bg }}><i style={{ background: P.panel }} /><i style={{ background: P.accent }} /></span><b>{P.label}</b></button>; })}</div>
            <h3>Layout</h3>
            <div className="ob-cards four">{['comfortable', 'standard', 'compact', 'accessible'].map((id) => <button key={id} className={(s.layout || 'comfortable') === id ? 'on' : ''} onClick={() => set({ layout: id })}><b>{LAYOUTS[id].label}</b><span>{LAYOUTS[id].blurb.split('.')[0]}.</span></button>)}</div>
            <h3>How do you want to take calls?</h3>
            <div className="ob-cards two"><button className={!autoTaking ? 'on' : ''} onClick={() => setAutoTaking(false)}><b>I will take the calls</b><span>Answer, ask the ECAS questions and categorise each call yourself.</span></button><button className={autoTaking ? 'on' : ''} onClick={() => setAutoTaking(true)}><b>Auto Call Taking</b><span>Calls arrive already triaged. You only allocate and dispatch.</span></button></div>
            <div className="ob-toggles"><label className="au-chk"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /><i><Ic n="check" /></i>Play alert sounds</label>
              <div className="ob-seg">{['24h', '12h'].map((x) => <button key={x} className={tf === x ? 'on' : ''} onClick={() => setTf(x)}>{x === '24h' ? '24-hour clock' : '12-hour clock'}</button>)}</div></div>
          </>}
          {step === 'practice' && <>
            <h1>Practice call</h1><p className="ob-lead">Take one call from ring to dispatch. {exp === 'experienced' ? 'You can skip this if you already know your way around.' : 'It takes about a minute.'}</p>
            <Practice onDone={(w) => { setPractised(w); setI(i + 1); }} />
          </>}
          {step === 'tour' && <>
            <h1>How it works</h1>
            <div className="tr"><div className="tr-vis" key={tip}>{slides[tip].v}</div><h2>{slides[tip].h}</h2><p>{slides[tip].p}</p>
              <div className="tr-nav"><button className="au-back sm" disabled={tip === 0} onClick={() => setTip(tip - 1)}>Previous page</button>
                <div className="au-dots">{slides.map((_, k) => <button key={k} className={k === tip ? 'on' : ''} aria-label={`Page ${k + 1}`} onClick={() => setTip(k)} />)}</div>
                <button className="au-ghost sm" disabled={tip === slides.length - 1} onClick={() => setTip(tip + 1)}>Next page</button></div></div>
          </>}
          {step === 'done' && <>
            <div className="so-tick" style={{ margin: '0 auto 18px' }}><Ic n="check" /></div>
            <h1 style={{ textAlign: 'center' }}>You are ready</h1>
            <p className="ob-lead" style={{ textAlign: 'center' }}>{practised >= 0 ? 'Practice call complete.' : 'You skipped the practice call.'} Your control room is set up.</p>
            <div className="ob-sum"><div><span>Name</span><b>{name || o.name}</b></div><div><span>Operator ID</span><b className="mono">{o.id}</b></div><div><span>Role</span><b>{role === 'Call Taker and Dispatcher' ? 'Both' : role}</b></div><div><span>Calls</span><b>{autoTaking ? 'Auto Call Taking' : 'You take the calls'}</b></div><div><span>Theme</span><b>{COLOURS[s.colour || 'dispatch-dark']?.label}</b></div></div>
          </>}
          {err && <div className="au-err" role="alert">{err}</div>}
        </div>
        <div className="ob-foot">
          {i > 0 && step !== 'done' ? <button className="au-back sm" onClick={() => setI(i - 1)}>Back</button> : <span />}
          <div className="ob-right">
            {step === 'welcome' && <button className="au-link" onClick={() => finish(true)}>Skip setup</button>}
            {step === 'practice' && <button className="au-link" onClick={() => setI(i + 1)}>Skip this part</button>}
            {step === 'done' ? <button className="au-go ob-go" disabled={busy} onClick={() => finish(false)}>{replay ? 'Finish' : 'Enter the control room'} <Ic n="arrow" /></button>
              : step === 'practice' ? null
              : step === 'tour' ? <button className="au-go ob-go" onClick={() => setI(i + 1)}>{tip === slides.length - 1 ? 'Finish tour' : 'Skip the rest'} <Ic n="arrow" /></button>
              : <button className="au-go ob-go" onClick={next}>{step === 'welcome' ? 'Get started' : 'Continue'} <Ic n="arrow" /></button>}
          </div>
        </div>
      </main>
    </div>
  );
}
