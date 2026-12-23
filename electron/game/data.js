// Static game content. The proper caller/dialogue library arrives in a later phase.
const COMPLAINTS = {
  1: ['Cardiac arrest', 'Not breathing', 'Choking, cannot speak', 'Severe bleeding, patient unconscious'],
  2: ['Chest pain', 'Stroke symptoms', 'Fall, suspected fractured hip', 'Difficulty breathing', 'Severe allergic reaction', 'Road traffic collision, injured'],
  3: ['Abdominal pain', 'Fall, back pain', 'Diabetic problem', 'Seizure, now recovered', 'Head injury, alert'],
  4: ['Minor injury', 'Unwell, not urgent', 'Chronic back pain', 'Minor burn'],
};
const FIRST = ['Margaret', 'John', 'Susan', 'David', 'Patricia', 'Michael', 'Linda', 'Robert', 'Barbara', 'James', 'Elizabeth', 'Peter', 'Aisha', 'Tom', 'Priya', 'Chloe', 'Dennis', 'Joan'];
const LAST = ['Henderson', 'Clarke', 'Patel', 'Williams', 'Brown', 'Taylor', 'Ahmed', 'Wilson', 'Evans', 'Thomas', 'Roberts', 'Walker', 'Wright', 'Hall', 'Green', 'Baker'];

// Used only until a region's map data has been downloaded. Positions are approximate.
const FALLBACK_ADDRESSES = [
  ['14 Overy Street, Dartford, DA1 1UP', 51.4448, 0.2160], ['Princes Road, Dartford', 51.4440, 0.2095],
  ['Joyce Green Lane, Dartford', 51.4560, 0.2540], ['The Croft, Swanscombe', 51.4480, 0.3000],
  ['High Street, Dartford', 51.4460, 0.2175], ['Watling Street, Dartford', 51.4400, 0.2300],
  ['Bow Arrow Lane, Dartford', 51.4410, 0.2080], ['Temple Hill Square, Dartford', 51.4500, 0.2330],
  ['High Street, Greenhithe', 51.4490, 0.2780], ['Stone Road, Stone', 51.4440, 0.2640],
  ['High Street, Northfleet', 51.4430, 0.3280], ['Bean Road, Greenhithe', 51.4340, 0.2850],
];
const FALLBACK_HOSPITALS = [
  [51.4285, 0.2650, 'Darent Valley Hospital', 1],
  [51.4275, 0.1004, "Queen Mary's Hospital", 0],
  [51.3836, 0.5260, 'Medway Maritime Hospital', 1],
];

module.exports = { COMPLAINTS, FIRST, LAST, FALLBACK_ADDRESSES, FALLBACK_HOSPITALS };
