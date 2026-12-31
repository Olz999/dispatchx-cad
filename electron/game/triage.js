// Pathways-style call taking: a hidden "truth" for each procedural call, the caller's replies to the questions the
// player asks, and the disposition (code and Category) worked out from the answers the player recorded.
// The question content is original and lives in src/shared/triage-bank.json so the screens can show it too.
const BANK = require('../../src/shared/triage-bank.json');
const NAMES = require('./names');

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const LAST = ['Higgins', 'Henderson', 'Clarke', 'Patel', 'Williams', 'Brown', 'Taylor', 'Ahmed', 'Wilson', 'Evans', 'Thomas', 'Roberts', 'Walker', 'Wright', 'Hall', 'Green', 'Baker'];
const AGO = ['a few minutes', 'about five minutes', 'about ten minutes', 'about fifteen minutes', 'about twenty minutes', 'twenty-five minutes or so', 'half an hour', 'about forty minutes', 'about an hour', 'an hour and a half', 'a couple of hours', 'about three hours', 'most of the morning', 'since last night'];
const CALLER_FIRST = ['Ngozi', 'Sam', 'Jenny', 'Mark', 'Helen', 'Ravi', 'Karen', 'Olu', 'Beth', 'Luke'];
const CALLER_LAST = ['Okonkwo', 'Reid', 'Shah', 'Murphy', 'Cole', 'Khan', 'Bell', 'Adeyemi', 'Foster', 'Lane'];

const CAT_NAME = ['', 'Category 1', 'Category 2', 'Category 3', 'Category 4', 'Urgent Non-Emergency', 'Category 5'];
// Urgent Non-Emergency calls only come from healthcare professionals who have already assessed the patient.
const BASE = JSON.parse(JSON.stringify(BANK.groups));
const baseGroup = (id) => BASE.find((g) => g.id === id);
const allGroups = () => BANK.groups.concat(BASE.filter((b) => !BANK.groups.some((g) => g.id === b.id)));
// Player's catalogue changes (see catalogue.js) laid over the built-in entries.
function applyCatalogue(cat) {
  cat = cat || {}; const edits = cat.edits || {}, removed = new Set(cat.removed || []);
  const mix = (b, e) => ({ ...b, label: e.label || b.label, code: e.code || b.code, desc: e.desc != null ? e.desc : b.desc, cat: e.cat || b.cat, terms: e.terms || [], alt: e.alt || [], grp: e.grp || '', enabled: e.enabled !== false, weight: e.enabled === false ? 0 : b.weight });
  const out = BASE.filter((b) => !removed.has(b.id)).map((b) => (edits[b.id] ? mix(b, edits[b.id]) : b));
  for (const c of cat.custom || []) { const b = BASE.find((x) => x.id === c.baseId); if (b) out.push({ ...mix(b, c), id: c.id, custom: true, baseId: c.baseId }); }
  BANK.groups = out;
}
const group = (id) => BANK.groups.find((g) => g.id === id) || BASE.find((g) => g.id === id) || (() => { const c = BANK.groups.find((g) => g.baseId === id); return c; })();
function weighted(allow) {
  const gs = BANK.groups.filter((g) => g.weight > 0 && (!allow || allow(g))); const tot = gs.reduce((a, g) => a + g.weight, 0);
  let r = Math.random() * tot; for (const g of gs) { r -= g.weight; if (r <= 0) return g; } return gs[0];
}
const fmtDob = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

const BREATH = { n: 'normal', d: 'difficult', i: 'ineffective' };
const CONSC = { a: 'awake', z: 'drowsy', u: 'unconscious' };

function newTruth(simMs, allow) {
  const g = weighted(allow);
  const sex = g.sex || (Math.random() < 0.5 ? 'm' : 'f');
  const sim = new Date(simMs);
  let age, dob, ageText;
  if (g.neo) { const days = 1 + Math.floor(rnd(0, 27)); age = 0; dob = new Date(simMs - days * 86400000); ageText = days + ' days old'; }
  else if (g.age[1] <= 1) { const mo = 1 + Math.floor(rnd(0, 11)); age = 0; dob = new Date(sim.getFullYear(), sim.getMonth() - mo, 1 + Math.floor(rnd(0, 27))); ageText = mo + ' months old'; }
  else { age = Math.round(rnd(g.age[0], g.age[1])); dob = new Date(sim.getFullYear() - age, Math.floor(rnd(0, 12)), 1 + Math.floor(rnd(0, 28))); ageText = age + ' years old'; }
  const nowYear = sim.getFullYear();
  let hcp = null, rel, knows, relText, callerSex, callerAge, callerFirst, callerSurname = null;
  const patientSurname = NAMES.last();
  if (g.hcp) {
    const hr = pick(NAMES.HCP_ROLES);
    const cs = Math.random() < 0.6 ? 'f' : 'm', cn = NAMES.person(cs, 24 + Math.floor(Math.random() * 38), nowYear, null);
    hcp = { role: hr.role, org: hr.org(), title: hr.title }; rel = hr.role; knows = true; relText = `the ${hr.role}`;
    callerFirst = cn.first; callerSurname = cn.name.split(' ').slice(1).join(' ');
  } else {
    const r = NAMES.pickRel(sex, age);
    rel = r.rel; knows = r.knows; relText = NAMES.relPhrase(r, sex, age);
    callerSex = r.callerSex || (Math.random() < 0.5 ? 'm' : 'f'); callerAge = Math.max(16, Math.min(95, r.caller(age)));
    const same = r.same === true || (typeof r.same === 'number' && Math.random() < r.same);
    callerSurname = same ? patientSurname : null;
    const cn = NAMES.person(callerSex, callerAge, nowYear, callerSurname); callerFirst = cn.first; callerSurname = cn.name.split(' ').slice(1).join(' ');
  }
  // Some calls carry a hidden escalation that is only found by asking the right question.
  const esc = !!(g.esc && Math.random() < 0.3);
  const st = (esc && g.esc.st) || g.st;
  return {
    group: g.id, esc, breathing: BREATH[st[0]], conscious: CONSC[st[1]], rel, relText, knows, hcp, vague: !hcp && Math.random() < 0.3, ago: pick(AGO),
    patient: { name: NAMES.person(sex, age, nowYear, patientSurname).name, sex, age, ageText, dob: fmtDob(dob) },
    callerName: hcp ? `${hcp.title} ${callerSurname}` : `${callerFirst} ${callerSurname}`, answers: {},
  };
}

function fill(text, t) {
  const m = t.patient.sex === 'm';
  const map = { he: m ? 'he' : 'she', He: m ? 'He' : 'She', his: m ? 'his' : 'her', His: m ? 'His' : 'Her', him: m ? 'him' : 'her', himself: m ? 'himself' : 'herself', rel: t.rel, ago: t.ago, caller: t.callerName, role: t.hcp ? t.hcp.role : '', org: t.hcp ? t.hcp.org : '' };
  text = text.replace(/\b([Mm])y \{rel\}/g, (_, c) => { const r = t.relText || 'my ' + t.rel; return c === 'M' ? r[0].toUpperCase() + r.slice(1) : r; });
  return text.replace(/\{(\w+)\}/g, (_, k) => (map[k] != null ? map[k] : _));
}

function openingLine(t) { return fill(pick(group(t.group).opening), t); }

// What the caller says, and a clean value the screen can pre-fill from it.
function coreReply(call, key, addrText) {
  const t = call.truth;
  const say = (a) => fill(pick(a), t);
  if (t.hcp) {
    if (key === 'breathing') return { text: say(["Yes, {he}'s breathing normally, no distress.", "Yes, breathing is fine, the respiratory rate is normal for {him}."]) };
    if (key === 'conscious') return { text: say(["Yes, {he}'s alert and talking to me.", "Yes, fully alert and orientated."]) };
    if (key === 'when') return { text: say(["I've just finished assessing {him}.", "I saw {him} about " + t.ago + " ago and I'm calling straight away."]), value: 'About ' + t.ago + ' ago' };
    if (key === 'people') return { text: 'No, just the one patient.', value: 'No' };
  }
  switch (key) {
    case 'breathing':
      if (t.breathing === 'normal') return { text: say(["Yes, {he}'s breathing, it looks normal to me.", "Yes, {he} is breathing ok."]) };
      if (t.breathing === 'difficult') return { text: say(["{He}'s breathing but it's really laboured and fast.", "Yes but {he}'s struggling for every breath."]) };
      return { text: t.conscious === 'unconscious' ? say(["{He}'s making a strange snoring sound, but I don't think {he}'s breathing properly at all.", "No, {he}'s not breathing, or just gasping every now and then!"]) : say(["No! {He} can't get any air in!", "{He}'s trying to breathe but nothing is going in."]) };
    case 'conscious':
      if (t.conscious === 'awake') return { text: say(["Yes, {he}'s awake and talking to me.", "Yes, {he} is awake."]) };
      if (t.conscious === 'drowsy') return { text: say(["{He}'s drowsy, keeps drifting off and doesn't make much sense.", "Sort of, {he}'s very sleepy and confused."]) };
      return { text: say(["No, {he} is completely unresponsive.", "No, I've tried shaking {him} and {he} won't wake."]) };
    case 'happened': {
      const line = say(group(t.group).happened); return { text: line, value: line };
    }
    case 'name':
      return t.knows || Math.random() < 0.4 ? { text: `${t.patient.name.split(' ')[0] === t.patient.name ? '' : 'Oh, '}${t.knows ? 'it\'s' : 'I think it\'s'} ${t.patient.name}.`, value: t.patient.name } : { text: say(["I'm sorry, I don't know {his} name, I've only just found {him}."]), value: '' };
    case 'dob':
      return t.knows ? { text: `It's ${t.patient.dob}.`, value: t.patient.dob } : { text: `Oh, I'm not entirely sure, ${t.patient.sex === 'm' ? 'he\'s' : 'she\'s'} about ${t.patient.ageText.replace(' old','')} old, I don't know the actual birth date, I'm sorry.`, value: '' };
    case 'address':
      return { text: `It's ${addrText}.`, value: addrText };
    case 'when':
      return { text: say(["It happened just now, about " + t.ago + " ago.", "Only " + t.ago + " ago, everything is happening so fast."]), value: 'About ' + t.ago + ' ago' };
    case 'people':
      if (group(t.group).mods.includes('Multiple Casualties')) return { text: say(["Yes, there are several people hurt, it's chaos here.", "Yes, more than one person is injured."]), value: 'Yes' };
      return { text: say(["No, it's just me and " + t.patient.name.split(' ')[0] + " here, nobody else is involved.", "No, only the patient."]), value: 'No' };
  }
  return { text: '...' };
}

function conditionReply(call, groupId, qid) {
  const g = group(groupId), t = call.truth, q = g && g.questions.find((x) => x.id === qid); if (!q) return { text: "I'm not sure what you mean." };
  const key = groupId + '.' + qid;
  if (qid === 'esc') { t.answers[key] = t.esc ? 'yes' : 'no'; return { text: fill(t.esc ? g.esc.yes : q.say[0], t) }; }
  if (!t.answers[key]) t.answers[key] = (t.vague && Math.random() < 0.12) ? 'unsure' : 'ok';
  if (t.answers[key] === 'unsure') return { text: fill(pick(["I'm sorry, I'm not sure, I can't really tell.", "I don't know, I'm so sorry, I can't tell."]), t) };
  return { text: fill(pick(q.say), t) };
}

const ADVICE = {
  arrest: 'Start CPR now. Lay the patient flat on a firm surface. Kneel beside them, put the heel of one hand on the centre of the chest and the other hand on top. Push hard and fast, about two pushes every second, and do not stop until help arrives or the patient wakes. If a defibrillator is available, send someone to fetch it.',
  1: 'An emergency ambulance is being arranged and will be sent as soon as possible. Stay with the patient. If their condition changes or they get worse, call us back on 999 immediately.',
  2: 'An emergency ambulance is being arranged and the next available ambulance will be allocated to the call as soon as possible. If the patient\'s condition changes or begins to deteriorate, please call us back on 999 immediately.',
  5: 'A transport request from a healthcare professional has been recorded. An ambulance will be arranged to take the patient to hospital within the agreed time. Please stay with the patient, make sure the hospital paperwork and medication list are ready, and call back on 999 if the patient gets worse.',
  6: '',
  3: 'An ambulance is being arranged. It may take some time to arrive. Keep the patient comfortable, do not give anything to eat or drink, and call back on 999 if their condition gets worse.',
  4: 'A response is being arranged and may take some time. Keep the patient comfortable and call back on 999 if their condition gets worse.',
};

const condGroup = (t) => t.group;

const MOD_AGE = (t) => (t.patient.ageText.includes('days') ? 'Neonatal' : t.patient.age < 1 ? 'Infant' : t.patient.age < 16 ? 'Paediatric' : t.patient.age >= 70 ? 'Elderly' : 'Adult');
// CAD modifiers: what the dispatcher needs to see at a glance.
function flags(call) {
  const t = call.truth, g = group(t.group), rec = (call.t && call.t.rec) || {};
  const f = [MOD_AGE(t)];
  if (rec.conscious === 'yes') f.push('Conscious'); else if (rec.conscious === 'no') f.push('Unconscious');
  if (rec.breathing === 'no') f.push('Not Breathing Normally'); else if (rec.breathing === 'yes') f.push(t.breathing === 'normal' ? 'Breathing Normally' : 'Abnormal Breathing');
  for (const m of g.mods) if (!f.includes(m)) f.push(m);
  return f;
}

function dispose(call) {
  const rec = (call.t && call.t.rec) || {};
  const t = call.truth, g = group(t.group), asked = (call.t && call.t.asked) || {};
  const escFound = !!(t.esc && g.esc && asked[g.id + '.esc']);
  const missed = !!(t.esc && g.esc && !escFound);
  if (rec.breathing === 'no' && rec.conscious === 'no') {
    const named = g.cat === 1;
    return { code: named ? g.code : 'CA1', category: 1, label: named ? g.label : 'Cardiac arrest', rationale: 'The patient is unconscious and not breathing effectively. This is treated as a cardiac arrest and needs an immediate Category 1 response.', advice: ADVICE.arrest, arrest: true, missed };
  }
  let cat = g.cat, why = `${g.label} - ${g.desc}.`;
  if (escFound && g.esc.cat < cat) { cat = g.esc.cat; why = `Escalated from ${CAT_NAME[g.cat]}: ${g.esc.why}.`; }
  const advice = cat === 6 ? `An ambulance is not needed for this call. ${g.pathway} If the patient's condition changes or gets worse, call us back on 999 straight away.` : ADVICE[cat];
  const extra = cat === 6 ? ' No ambulance response is required. Alternative community pathway.' : cat === 5 ? ' Healthcare professional request, patient needs transport to hospital.' : '';
  return { code: g.code, category: cat, label: g.label, advice, rationale: `${CAT_NAME[cat]}. ${why}${extra}`, missed, noResponse: cat === 6, pathway: cat === 6 ? g.pathway : '' };
}

module.exports = { applyCatalogue, baseGroup, allGroups, CAT_NAME, BANK, newTruth, openingLine, coreReply, conditionReply, dispose, group, condGroup, flags };
