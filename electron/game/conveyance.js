'use strict';
// How likely a patient is to need hospital, by what is actually wrong with them.
// Keys are the triage group id without its category suffix (e.g. "chest-pain-c2" -> "chest-pain").
// Anything not listed falls back to a default for its category.
const DEFAULT = { 1: 0.97, 2: 0.88, 3: 0.5, 4: 0.12, 5: 1, 6: 0 };
const BY_GROUP = {
  // Category 1
  'choking': 0.9, 'severe-asthma': 0.95, 'seizure-ongoing': 0.92, 'drowning': 1, 'poisoning-critical': 1,
  // Category 2
  'chest-pain': 1, 'cardiac-problem': 1, 'stroke-neurological': 1, 'tia': 0.95, 'sepsis-suspected': 1, 'gastrointestinal-bleeding': 1,
  'major-trauma-serious': 1, 'rtc-significant-injury-suspected': 0.98, 'rtc-pedestrian': 0.97, 'rtc-cyclist': 0.95, 'rtc-motorcyclist': 0.97,
  'childbirth-complicated': 1, 'maternity-complication': 0.98, 'spinal-injury-suspected': 1, 'crush-injury': 0.98, 'fall-height': 0.95,
  'self-harm-serious-injury': 0.95, 'poisoning-overdose-serious': 0.95, 'bleeding-serious': 0.92, 'abdominal-pain-severe': 0.92,
  'head-injury': 0.85, 'fall-injury-unknown': 0.78, 'upper-back-pain': 0.85, 'asthma-acute': 0.8, 'breathing-difficulty': 0.85,
  'allergic-reaction-severe': 0.85, 'unconscious-now-responsive': 0.85, 'burns-serious': 0.9, 'scald-serious': 0.88, 'fracture-serious': 0.92,
  'dislocation-serious': 0.9, 'electric-shock-serious': 0.9, 'drowning-responsive': 0.95, 'child-seriously-unwell': 0.85, 'eye-injury-serious': 0.85,
  'assault-serious-injury': 0.85, 'diabetic-problem': 0.7, 'seizure-recovery': 0.7, 'mental-health-immediate-risk': 0.6,
  // Category 3
  'labour-established': 1, 'overdose-suspected': 0.85, 'fracture-suspected': 0.85, 'dislocation-stable': 0.8, 'kidney-stone-suspected': 0.7,
  'fire-casualty-reported': 0.7, 'fall-elderly-person': 0.7, 'pregnancy-urgent': 0.65, 'fall-injured': 0.6, 'limb-injury': 0.6, 'rtc-minor-injury': 0.6,
  'postnatal-problem': 0.6, 'abdominal-pain': 0.55, 'infection': 0.5, 'dehydration': 0.5, 'palpitations': 0.5, 'breathing-problem-mild': 0.5,
  'wound-significant': 0.5, 'eye-problem-urgent': 0.5, 'fever-high-temperature': 0.45, 'dizziness-vertigo': 0.45, 'child-unwell': 0.45,
  'mental-health-urgent': 0.45, 'urinary-problem': 0.4, 'seizure-known-condition': 0.4, 'animal-bite': 0.4, 'alcohol-related': 0.35,
  'headache': 0.35, 'vomiting': 0.35, 'hyperglycaemia': 0.35, 'fainting-recovered': 0.35, 'burns-minor': 0.35, 'scald-minor': 0.35,
  'back-pain-upper': 0.35, 'back-pain-lower': 0.28, 'diabetic-problem-uncomplicated': 0.3, 'concern-for-welfare': 0.25, 'diarrhoea': 0.25,
  'nosebleed-persistent': 0.25, 'medication-problem': 0.25, 'hypoglycaemia-responsive': 0.2, 'dental-problem-urgent': 0.2,
  'palliative-care-urgent': 0.15, 'insect-sting-local-reaction': 0.15, 'social-care-breakdown': 0.1,
  // Category 4
  'sprain-strain': 0.2, 'limb-pain-minor': 0.2, 'eye-problem-minor': 0.12, 'medical-minor': 0.15, 'minor-cut-abrasion': 0.1, 'minor-burn': 0.1, 'minor-scald': 0.1,
  'headache-mild': 0.1, 'wound-review': 0.1, 'care-home-non-urgent': 0.1, 'transport-non-urgent': 0.1, 'dental-problem-stable': 0.08,
  'fall-non-injury': 0.05, 'dressing-problem': 0.05, 'anxiety-non-urgent': 0.05, 'welfare-non-urgent': 0.05, 'mobility-assistance': 0.03,
  'medication-query': 0.03, 'social-problem': 0.02, 'non-injury-lift-request': 0.02, 'general-medical-advice': 0.02,
};
const stem = (id) => String(id || '').replace(/-c[1-6]$/, '');

/** Chance (0 to 1) that this incident's patient needs hospital. Age nudges it: the very old and very young are taken in more often. */
function conveyChance(inc) {
  const native = Number((String(inc.groupId || '').match(/-c([1-6])$/) || [])[1]) || inc.category;
  let base = BY_GROUP[stem(inc.groupId)] ?? DEFAULT[inc.category] ?? 0.5;
  if (inc.category < native) base = Math.max(base, DEFAULT[inc.category] ?? 0);   // found to be more serious than the usual call of this type
  if (base >= 1 || base <= 0) return base;
  const age = inc.patient && inc.patient.age;
  let p = base;
  if (typeof age === 'number') { if (age >= 80) p += 0.12; else if (age >= 65) p += 0.06; else if (age < 5) p += 0.08; }
  return Math.max(0.01, Math.min(0.99, p));
}
module.exports = { conveyChance, BY_GROUP, DEFAULT };
