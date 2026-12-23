// Hospitals: where they are, what they can treat, how busy they are, and which one suits which patient.
// Locations and services follow the real hospitals around Dartford (Kent and South East London trauma and stroke networks).
// Specialisms are the best available understanding and are meant for a game, not for planning real care.
//   ed      emergency department          paeds     children's emergency care      maternity  maternity unit
//   stroke  hyper acute stroke unit        mtc       major trauma centre            tu         trauma unit
//   ppci    heart attack (primary PCI)     miu       minor injuries unit only
const CURATED = [
  { id: 'darent-valley', address: 'Darenth Wood Road, Dartford, DA2 8DA', name: 'Darent Valley Hospital', short: 'Darent Valley', lat: 51.4350, lng: 0.2583, emergency: true, caps: ['ed', 'paeds', 'maternity', 'stroke'], bays: 8 },
  { id: 'medway', address: 'Windmill Road, Gillingham, ME7 5NY', name: 'Medway Maritime Hospital', short: 'Medway', lat: 51.3805, lng: 0.5285, emergency: true, caps: ['ed', 'paeds', 'maternity', 'tu'], bays: 8 },
  { id: 'qe-woolwich', address: 'Stadium Road, Woolwich, London, SE18 4QH', name: 'Queen Elizabeth Hospital, Woolwich', short: 'QE Woolwich', lat: 51.4822, lng: 0.0700, emergency: true, caps: ['ed', 'paeds', 'maternity', 'tu'], bays: 7 },
  { id: 'pruh', address: 'Farnborough Common, Orpington, BR6 8ND', name: 'Princess Royal University Hospital', short: 'Princess Royal', lat: 51.3668, lng: 0.0555, emergency: true, caps: ['ed', 'paeds', 'maternity', 'stroke', 'tu'], bays: 8 },
  { id: 'lewisham', address: 'Lewisham High Street, London, SE13 6LH', name: 'University Hospital Lewisham', short: 'Lewisham', lat: 51.4503, lng: -0.0203, emergency: true, caps: ['ed', 'paeds', 'maternity', 'tu'], bays: 7 },
  { id: 'kings', address: 'Denmark Hill, London, SE5 9RS', name: "King's College Hospital", short: "King's College", lat: 51.4685, lng: -0.0939, emergency: true, caps: ['ed', 'paeds', 'maternity', 'stroke', 'mtc', 'ppci'], bays: 10 },
  { id: 'st-thomas', address: 'Westminster Bridge Road, London, SE1 7EH', name: "St Thomas' Hospital", short: "St Thomas'", lat: 51.4981, lng: -0.1186, emergency: true, caps: ['ed', 'paeds', 'maternity', 'tu', 'ppci'], bays: 9 },
  { id: 'queen-marys', address: 'Frognal Avenue, Sidcup, DA14 6LT', name: "Queen Mary's Hospital, Sidcup", short: "Queen Mary's", lat: 51.4271, lng: 0.1004, emergency: false, caps: ['miu'], bays: 2 },
];

const CAP_LABEL = { ed: 'A&E', paeds: 'Children', maternity: 'Maternity', stroke: 'Stroke', mtc: 'Major trauma', tu: 'Trauma unit', ppci: 'Heart attack', miu: 'Minor injuries' };
const hav = (a, b, c, d) => { const R = 6371000, r = Math.PI / 180, dl = (c - a) * r, dg = (d - b) * r; const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

/** The hospitals for a region: the curated list when the play area is near Dartford and South East London, else the ones found on the map. */
function build(region, found) {
  const c = region && region.center;
  const near = !c || CURATED.some((h) => hav(c[0], c[1], h.lat, h.lng) < 12000);
  if (near) return CURATED.map((h) => ({ ...h }));
  return (found || []).map((h, i) => ({ id: 'h' + i, name: h.name, short: h.name, lat: h.lat, lng: h.lng, emergency: !!h.emergency, caps: h.emergency ? ['ed', 'paeds', 'maternity'] : ['miu'], bays: 6 }));
}
/** Brings a saved hospital up to date (older saves had only a name and a position) and keeps its live values. */
function enrich(h) {
  const base = CURATED.find((x) => x.id === h.id || x.name === h.name);
  const o = { ...(base || {}), ...h };
  if (!o.id) o.id = String(o.name || 'h').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (!o.caps) o.caps = o.emergency ? ['ed', 'paeds', 'maternity'] : ['miu'];
  o.bays = o.bays || 6; o.short = o.short || o.name;
  if (typeof o.load !== 'number') o.load = 0.3 + Math.random() * 0.25;
  o.divertUntil = o.divertUntil || 0; o.queue = o.queue || [];
  return o;
}

const levelOf = (load) => (load < 0.5 ? 'Normal' : load < 0.7 ? 'Busy' : load < 0.88 ? 'Under pressure' : 'Critical');
const rnd = (a, b) => a + Math.random() * (b - a);
/** Minutes a crew waits at the door before handover starts. */
function waitMinutes(load) {
  return load < 0.5 ? rnd(1, 3) : load < 0.7 ? rnd(4, 9) : load < 0.88 ? rnd(10, 22) : rnd(22, 45);
}

/** What the patient needs, worked out from the call type, age and category. */
function needOf(inc) {
  const t = `${inc.details?.callType || ''} ${inc.complaint || ''}`.toLowerCase();
  const age = inc.patient?.age ?? 40, cat = inc.category;
  let need;
  if (/stroke|\btia\b|transient ischaem/.test(t)) need = { id: 'stroke', label: 'Suspected stroke', best: 'stroke', hint: 'Needs a hyper acute stroke unit' };
  else if (/major trauma|rtc - critical|rollover|burns - critical|catastrophic|crush|stab|gunshot|penetrating|electrocution - critical/.test(t)) need = { id: 'trauma', label: 'Major trauma', best: 'mtc', ok: 'tu', hint: 'Needs a major trauma centre, or a trauma unit at the least' };
  else if (/maternity|labour|pregnan|newborn|obstetric|childbirth|birth/.test(t)) need = { id: 'maternity', label: 'Maternity', best: 'maternity', hint: 'Needs a hospital with a maternity unit' };
  else if (/chest pain|cardiac|heart/.test(t) && !/arrest/.test(t) && cat <= 2) need = { id: 'ppci', label: 'Possible heart attack', best: 'ppci', ok: 'ed', hint: 'Best at a heart attack centre, an A&E can also treat' };
  else if (age < 16 && cat <= 3) need = { id: 'paeds', label: 'Child', best: 'paeds', hint: "Needs a children's emergency service" };
  else need = { id: 'ed', label: 'General emergency', best: 'ed', hint: 'Any emergency department' };
  need.serious = cat === 1 || ['stroke', 'trauma', 'ppci'].includes(need.id) || (need.id === 'maternity' && cat <= 2);
  return need;
}
/** 'best' (right place), 'ok' (can treat but not ideal, small delay) or 'bad' (cannot treat, the hospital will redirect). */
function suitability(h, need, cat) {
  if (!h.caps.includes('ed') && h.caps.includes('miu')) return cat >= 4 && need.id === 'ed' ? 'ok' : 'bad';
  if (h.caps.includes(need.best)) return 'best';
  if (need.ok && h.caps.includes(need.ok)) return 'ok';
  if (need.id === 'ppci' || need.id === 'ed') return 'ok';
  return 'bad';
}
/** The nearest hospital that can properly treat this patient, used when the first choice sends them to the wrong place. */
function nearestSuitable(list, need, cat, lat, lng, skipId) {
  const c = list.filter((h) => h.id !== skipId && !(h.divertUntil > 0) && suitability(h, need, cat) !== 'bad');
  const best = c.filter((h) => suitability(h, need, cat) === 'best');
  const pool = best.length ? best : c;
  return pool.reduce((b, h) => (!b || hav(lat, lng, h.lat, h.lng) < hav(lat, lng, b.lat, b.lng) ? h : b), null);
}

/** Moves each hospital's pressure on a little and starts or ends diverts. Calls notify(kind, params) for changes the player should hear about. */
function tick(list, simMs, dtMs, notify) {
  const dt = Math.min(dtMs / 1000, 30), hr = new Date(simMs).getHours();
  for (const h of list) {
    if (!h.caps.includes('ed')) continue;
    const waiting = (h.queue || []).length;
    const target = 0.38 + (hr >= 10 && hr <= 22 ? 0.17 : 0) + (hr >= 17 && hr <= 21 ? 0.08 : 0) + waiting * 0.05;
    h.load = Math.max(0.1, Math.min(1, h.load + (target - h.load) * (dt / 480) + (Math.random() - 0.5) * 0.02 * Math.sqrt(dt)));
    if (h.divertUntil > 0 && simMs >= h.divertUntil) { h.divertUntil = 0; h.load = Math.max(0.2, h.load - 0.12); notify('hospitalDivertEnd', { text: `${h.short} has reopened to ambulance arrivals.`, hospitalId: h.id }); }
    else if (!h.divertUntil && Math.random() < (h.load > 0.85 ? 1 / 5400 : 1 / 54000) * dt) {
      h.divertUntil = simMs + rnd(8, 12) * 60000;
      notify('hospitalDivert', { text: `${h.short} is on divert and closed to ambulance arrivals.`, hospitalId: h.id });
    }
  }
}

module.exports = { CURATED, CAP_LABEL, build, enrich, levelOf, waitMinutes, needOf, suitability, nearestSuitable, tick, hav };
