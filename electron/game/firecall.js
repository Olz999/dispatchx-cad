'use strict';
// Fire call taking. A 999 call starts with "Which service do you need?". A fire call then asks six questions, then
// follow-ups for the incident type. The fire incident is created as soon as the address and what has happened are known,
// so crews can be sent while the call carries on. Later answers can change the type, the grade, the flags and link an ambulance incident.
const FC = require('../../src/shared/fire-calls.json');
const FIRE = require('../../src/shared/fire-incidents.json');
const NAMES = require('./names');
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const BYID = Object.fromEntries(FIRE.types.map((t) => [t.id, t]));
const GR = FIRE.grades;
const SPREAD = { 'building-fire': 0.35, 'industrial-fire': 0.5, wildfire: 0.4, 'vehicle-fire': 0.15, 'bin-fire': 0.15, 'high-rise': 0.4, 'fire-persons': 0.4 };
const DEFAULT_LINK = { category: 2, complaint: 'Fire: people hurt', required: 1, people: 1 };
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? o[k] : _));
const followOf = (typeId) => (FC.types[typeId] || { follow: [] }).follow;

const methods = {
  /** What is really going on at a fire call. The caller only reveals it as the player asks. */
  fireCallTruth(t) {
    const year = new Date(this.s.clock.sim).getFullYear();
    const cn = NAMES.person(Math.random() < 0.5 ? 'm' : 'f', Math.round(rnd(22, 70)), year, null).name;
    const trapped = ['fire-persons', 'rtc-trapped', 'collapse', 'water-person', 'height-rescue'].includes(t.id);
    const h = {
      trapped, inside: t.id === 'fire-persons' || (t.id === 'building-fire' && Math.random() < 0.22),
      smoke: t.id === 'fire-alarm' && Math.random() < 0.2, against: t.id === 'bin-fire' && Math.random() < 0.25, homes: t.id === 'wildfire' && Math.random() < 0.35,
      unwell: t.id === 'stuck-lift' && Math.random() < 0.2, cutoff: t.id === 'flooding' && Math.random() < 0.2,
      spread: Math.random() < (SPREAD[t.id] ?? 0.05), flags: [],
    };
    h.hurt = Math.random() < (trapped || h.inside ? 0.7 : 0.05);
    for (const [f, p] of t.hazards || []) if (Math.random() < p) h.flags.push(f);
    return { service: 'fire', group: t.id, h, callerName: cn, callerType: 'Member of the public', answers: {} };
  },
  /** What the caller has said and been asked so far, as the truth the player can see through their answers. */
  fireKnown(c) {
    const asked = c.t.asked, h = this.fireHidden(c), T = BYID[c.truth.group], k = { flags: [] };
    if (asked.trapped) { k.trapped = !!(h.trapped || h.inside); k.inside = !!h.inside; }
    if (asked.hurt) k.hurt = !!h.hurt;
    if (asked.spread) { k.spread = !!h.spread; k.flags.push(...h.flags); }
    for (const f of followOf(T.id)) {
      if (!asked['f.' + f.id] || !f.reveals) continue;
      if (f.reveals.startsWith('flag:')) { for (const fl of f.reveals.slice(5).split('|')) if (h.flags.includes(fl) && !k.flags.includes(fl)) k.flags.push(fl); }
      else if (f.reveals !== 'none') k[f.reveals] = !!h[f.reveals];
    }
    if (asked['f.people'] && 'inside' in h) k.inside = k.inside || !!h.inside;
    return k;
  },
  /** The hidden facts as the caller will give them. Without ambulance cover callers do not report injured or trapped people (the 27 Dec rule). */
  fireHidden(c) {
    const h = { ...c.truth.h }, T = BYID[c.truth.group];
    if (c.ambCover === false && !(T.needs && (T.needs.services || []).includes('ambulance'))) { h.hurt = false; h.inside = false; }
    return h;
  },
  /** Work out the incident type, grade, flags and link from what the player has found out. */
  fireDispose(c) {
    const base = BYID[c.truth.group], h = this.fireHidden(c), k = this.fireKnown(c), why = [], missed = [];
    let typeId = base.id, grade = base.grade;
    if (base.id === 'building-fire') { if (k.inside) { typeId = 'fire-persons'; grade = 'emergency'; why.push('someone is inside, so this is Fire, persons reported'); } else if (h.inside) missed.push('whether anyone was inside'); }
    if (base.id === 'fire-alarm') { if (k.smoke) { typeId = 'building-fire'; grade = 'emergency'; why.push('smoke was seen, so this is a Building fire'); } else if (h.smoke) missed.push('whether there was smoke'); }
    const up = (key, text, label) => { if (k[key]) { grade = 'emergency'; why.push(text); } else if (h[key]) missed.push(label); };
    if (base.id === 'bin-fire') up('against', 'the fire is against a building or vehicle', 'whether it was against a building');
    if (base.id === 'wildfire') up('homes', 'the fire is moving towards homes or roads', 'whether it was moving towards homes');
    if (base.id === 'stuck-lift') up('unwell', 'someone in the lift is unwell', 'whether anyone was unwell');
    if (base.id === 'flooding') up('cutoff', 'someone cannot get out', 'whether anyone was cut off');
    const T = BYID[typeId], flags = [...k.flags]; if (k.spread) flags.push('Fire Spreading');
    const persons = !!T.persons || !!k.trapped;
    if (persons) flags.unshift('Persons Reported');
    const wantLink = !!T.link || !!k.hurt;   // a job that always involves casualties, or a caller who says someone is hurt
    const link = wantLink && c.ambCover !== false;
    return { service: 'fire', typeId, label: T.label, grade, gradeName: GR[grade].name, category: GR[grade].cat, personsReported: persons, flags: Array.from(new Set(flags)), link,
      advice: (FC.types[base.id] || {}).advice || 'Keep well away and wait for the crews.', rationale: `${GR[grade].name}. ${T.label}.${why.length ? ' Raised because ' + why.join(' and ') + '.' : ''}`, missed, code: 'FIRE' };
  },

  /** One question to the caller. Returns the reply and records what was learned. */
  async fireAsk(c, key) {
    if (c.t.asked[key]) return { ok: true };
    const T = BYID[c.truth.group], t = c.truth;
    if (!c.pre) { try { c.pre = await this.addressNow({ group: T.id }); } catch { /* the address question reports it */ } }
    if (c.ambCover === undefined) { try { c.ambCover = c.pre ? await this.coveredBy(this.stationsOfService('ambulance'), c.pre) : true; } catch { c.ambCover = true; } }
    const h = this.fireHidden(c); let ask, text, value;
    if (key.startsWith('f.')) {
      const f = followOf(T.id).find((x) => x.id === key.slice(2)); if (!f) return { ok: false };
      ask = f.ask;
      if (f.say) { text = pick(f.say); value = text; }
      else {
        let yes; const r = f.reveals || 'none';
        if (r === 'none') yes = true; else if (r.startsWith('flag:')) yes = r.slice(5).split('|').some((x) => h.flags.includes(x)); else yes = !!h[r];
        text = pick(yes ? f.yes : f.no); value = text;
      }
    } else {
      ask = FC.core[key] && FC.core[key].ask; if (!ask) return { ok: false };
      if (key === 'address') { text = `It's ${(c.pre && c.pre.text) || 'near Dartford'}.`; value = c.pre && c.pre.text; }
      else if (key === 'happened') { text = pick(FC.types[T.id].happened); value = text; }
      else if (key === 'trapped') { text = h.trapped || h.inside ? pick(FC.replies.trapped.yes) : T.id === 'stuck-lift' ? pick(FC.replies.trapped.lift) : pick(FC.replies.trapped.no); value = h.trapped || h.inside ? 'Yes' : 'No'; }
      else if (key === 'hurt') { text = h.hurt ? pick(FC.replies.hurt.yes) : pick(FC.replies.hurt.no); value = h.hurt ? 'Yes' : 'No'; }
      else if (key === 'spread') {
        text = pick(h.spread ? FC.replies.spread.spreading : FC.replies.spread.still);
        if (h.flags.length) text += ' ' + pick(FC.replies.spread.danger); else if (!h.spread) text += ' ' + pick(FC.replies.spread.clear);
        value = (h.spread ? 'Spreading' : 'Not spreading') + (h.flags.length ? ', hazards nearby' : '');
      }
      else if (key === 'name') { text = `It's ${t.callerName}. ${pick(FC.name.safe)}`; value = t.callerName; }
    }
    c.transcript.push({ who: 'me', text: ask }, { who: 'caller', text });
    c.t.asked[key] = true; if (value != null) c.t.said[key] = value;
    await this.fireSync(c);
    return { ok: true };
  },

  /** Keep the fire incident in step with what the player has found out. It is created once the address and what happened are known. */
  async fireSync(c) {
    const d = this.fireDispose(c); c.disposition = { ...d, rationale: d.rationale };
    const s = this.s;
    let inc = c.incidentId ? s.incidents.find((i) => i.id === c.incidentId) : null;
    if (!inc) {
      if (!(c.t.asked.address && c.t.asked.happened && c.pre)) return null;
      inc = this.createFireIncident(BYID[d.typeId], c.pre, { fromCall: true, grade: d.grade, callerName: c.truth.callerName, callerNumber: c.number, noLink: true });
      c.incidentId = inc.id; this.tl(inc, 'Call being taken. Crews can be sent now.');
    } else if (inc.status === 'CLEARED') return inc;
    if (inc.typeId !== d.typeId) this.fireRetype(inc, BYID[d.typeId]);
    if (GR[d.grade].cat !== inc.category) this.fireChangeGrade(inc, d.grade, 'after more was learned from the caller');
    for (const f of d.flags) this.addFlag(inc, f);
    inc.details.hazards = (inc.details.flags || []).filter((f) => f !== 'Persons Reported').join(', ');
    if (d.personsReported && !inc.personsReported) { inc.personsReported = true; this.tl(inc, 'Persons reported'); }
    if (d.link && !inc.linksMade) {
      const T = BYID[inc.typeId];
      inc.linksMade = true;
      this.createLinkedAmbulance(inc, T, T.link || DEFAULT_LINK);
      if (T.policeLink) this.createLinkedPolice(inc);   // an RTC with a trapped person also brings the police, if the player has them
    }
    return inc;
  },
  /** The caller said more, so the job is now a different type. The attendance changes; crews already sent stay sent. */
  fireRetype(inc, t) {
    const old = inc.complaint;
    inc.typeId = t.id; inc.complaint = t.label; inc.attend = t.attend.map((x) => ({ ...x })); inc.required = inc.attend.reduce((a, x) => a + x.n, 0);
    inc.workMin = Math.max(inc.workMin, Math.round(rnd(t.workMin[0], t.workMin[1]))); inc.personsReported = !!t.persons || inc.personsReported;
    if (inc.details) { inc.details.callType = t.label; inc.details.description = t.description; }
    this.tl(inc, `Incident changed from ${old} to ${t.label}`); this.log('info', `Incident ${inc.id} is now ${t.label}.`);
    this.alert('catChange', { title: 'FIRE INCIDENT CHANGED', text: `${inc.id} · ${old} → ${t.label}`, incidentId: inc.id });
  },

  /** The opening of a call when the player owns a fire station. */
  fireServiceLine(truth) { return pick(FC.service.says[truth.service === 'fire' ? 'fire' : 'ambulance']); },
};
function install(Engine) { Object.assign(Engine.prototype, methods); }
module.exports = { install, FC };
