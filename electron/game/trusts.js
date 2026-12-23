// UK ambulance service areas, matched by the council / county names that appear in an address.
// A call is only generated inside an area the player covers, so a Dartford start never gets Essex or London calls.
const TRUSTS = {
  SECAmb: { name: 'South East Coast Ambulance Service', areas: ['kent', 'medway', 'surrey', 'east sussex', 'west sussex', 'brighton and hove', 'berkshire', 'bracknell forest', 'reading', 'slough', 'west berkshire', 'windsor and maidenhead', 'wokingham'] },
  LAS: { name: 'London Ambulance Service', areas: ['greater london', 'london', 'city of london', 'barking and dagenham', 'barnet', 'bexley', 'brent', 'bromley', 'camden', 'croydon', 'ealing', 'enfield', 'greenwich', 'hackney', 'hammersmith and fulham', 'haringey', 'harrow', 'havering', 'hillingdon', 'hounslow', 'islington', 'kensington and chelsea', 'kingston upon thames', 'lambeth', 'lewisham', 'merton', 'newham', 'redbridge', 'richmond upon thames', 'southwark', 'sutton', 'tower hamlets', 'waltham forest', 'wandsworth', 'westminster'] },
  EEAST: { name: 'East of England Ambulance Service', areas: ['essex', 'thurrock', 'southend-on-sea', 'hertfordshire', 'bedfordshire', 'central bedfordshire', 'bedford', 'luton', 'cambridgeshire', 'peterborough', 'norfolk', 'suffolk'] },
  SCAS: { name: 'South Central Ambulance Service', areas: ['oxfordshire', 'buckinghamshire', 'milton keynes', 'hampshire', 'southampton', 'portsmouth'] },
  SWAST: { name: 'South Western Ambulance Service', areas: ['cornwall', 'isles of scilly', 'devon', 'plymouth', 'torbay', 'somerset', 'dorset', 'bournemouth', 'poole', 'bournemouth christchurch and poole', 'gloucestershire', 'wiltshire', 'swindon', 'bristol', 'bath and north east somerset', 'north somerset', 'south gloucestershire'] },
  EMAS: { name: 'East Midlands Ambulance Service', areas: ['lincolnshire', 'north lincolnshire', 'north east lincolnshire', 'nottinghamshire', 'nottingham', 'derbyshire', 'derby', 'leicestershire', 'leicester', 'rutland', 'northamptonshire', 'north northamptonshire', 'west northamptonshire'] },
  WMAS: { name: 'West Midlands Ambulance Service', areas: ['west midlands', 'birmingham', 'coventry', 'wolverhampton', 'dudley', 'sandwell', 'solihull', 'walsall', 'staffordshire', 'stoke-on-trent', 'shropshire', 'telford and wrekin', 'herefordshire', 'worcestershire', 'warwickshire'] },
  NWAS: { name: 'North West Ambulance Service', areas: ['greater manchester', 'manchester', 'bolton', 'bury', 'oldham', 'rochdale', 'salford', 'stockport', 'tameside', 'trafford', 'wigan', 'merseyside', 'liverpool', 'knowsley', 'sefton', 'st helens', 'wirral', 'lancashire', 'blackpool', 'blackburn with darwen', 'cheshire', 'cheshire east', 'cheshire west and chester', 'halton', 'warrington', 'cumbria'] },
  YAS: { name: 'Yorkshire Ambulance Service', areas: ['west yorkshire', 'leeds', 'bradford', 'calderdale', 'kirklees', 'wakefield', 'south yorkshire', 'sheffield', 'barnsley', 'doncaster', 'rotherham', 'north yorkshire', 'york', 'east riding of yorkshire', 'kingston upon hull', 'hull'] },
  NEAS: { name: 'North East Ambulance Service', areas: ['northumberland', 'tyne and wear', 'newcastle upon tyne', 'gateshead', 'north tyneside', 'south tyneside', 'sunderland', 'county durham', 'durham', 'darlington', 'hartlepool', 'middlesbrough', 'redcar and cleveland', 'stockton-on-tees'] },
  WAST: { name: 'Welsh Ambulance Services', areas: ['wales', 'cymru'] },
  SAS: { name: 'Scottish Ambulance Service', areas: ['scotland', 'alba'] },
  NIAS: { name: 'Northern Ireland Ambulance Service', areas: ['northern ireland'] },
};
const norm = (s) => String(s).toLowerCase().replace(/^(london borough of|royal borough of|city of|county of)\s+/, '').replace(/\s+(county|borough|district)$/, '').replace(/\s+/g, ' ').trim();
const LOOKUP = new Map();
for (const [id, t] of Object.entries(TRUSTS)) for (const a of t.areas) LOOKUP.set(norm(a), id);
LOOKUP.set('london', 'LAS'); LOOKUP.set('greater london', 'LAS');

// areas: any list of place names from an address (county, borough, state district ...). Returns a trust id or null.
function trustOf(areas) {
  if (!areas) return null;
  const hits = {};
  for (const a of areas) { const id = LOOKUP.get(norm(a)); if (id) hits[id] = (hits[id] || 0) + 1; }
  const ids = Object.keys(hits); if (!ids.length) return null;
  return ids.sort((a, b) => hits[b] - hits[a])[0];
}
const list = () => Object.entries(TRUSTS).map(([id, t]) => ({ id, name: t.name }));
module.exports = { TRUSTS, trustOf, list };
