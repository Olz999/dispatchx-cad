import { Icon } from './ui';

export type Meta = { icon: string; tone: string; role?: string };
export const VEH: Record<string, Meta> = {
  CFR: { icon: 'users', tone: 'teal', role: 'Community' }, ECFR: { icon: 'users', tone: 'teal', role: 'Community' },
  SRV: { icon: 'car', tone: 'green', role: 'Response' }, DCA: { icon: 'truck', tone: 'blue', role: 'Ambulance' },
  OTL: { icon: 'star', tone: 'indigo', role: 'Command' }, PPSRV: { icon: 'car', tone: 'green', role: 'Response' },
  CCSRV: { icon: 'pulse', tone: 'red', role: 'Critical care' }, IRU: { icon: 'flame', tone: 'orange', role: 'Specialist' },
  ATV: { icon: 'mountain', tone: 'orange', role: 'Specialist' }, MCU: { icon: 'users', tone: 'purple', role: 'Major incident' },
  ACU: { icon: 'radio', tone: 'purple', role: 'Major incident' }, WV: { icon: 'heart', tone: 'pink', role: 'Welfare' },
  // Fire
  'W-PUMP': { icon: 'truck', tone: 'red', role: 'Pump' }, 'R-PUMP': { icon: 'truck', tone: 'orange', role: 'Pump' },
  FO: { icon: 'car', tone: 'red', role: 'Officer' }, FCU: { icon: 'radio', tone: 'purple', role: 'Officer' },
  WFU: { icon: 'flame', tone: 'green', role: 'Specialist' }, ALP: { icon: 'up', tone: 'sky', role: 'Specialist' }, WRU: { icon: 'droplet', tone: 'sky', role: 'Specialist' },
  HRU: { icon: 'wrench', tone: 'slate', role: 'Specialist' }, RRU: { icon: 'mountain', tone: 'indigo', role: 'Specialist' }, HAZMAT: { icon: 'warn', tone: 'amber', role: 'Specialist' },
  WC: { icon: 'droplet', tone: 'teal', role: 'Support' }, WU: { icon: 'heart', tone: 'pink', role: 'Support' }, BFU: { icon: 'flame', tone: 'amber', role: 'Support' },
  // Police
  IRV: { icon: 'car', tone: 'blue', role: 'Response' }, PVAN: { icon: 'truck', tone: 'slate', role: 'Transport' }, TC: { icon: 'car', tone: 'indigo', role: 'Roads' },
  DSU: { icon: 'users', tone: 'amber', role: 'Specialist' }, DRONE: { icon: 'plane', tone: 'sky', role: 'Specialist' }, CIU: { icon: 'search', tone: 'teal', role: 'Roads' },
  PSU: { icon: 'users', tone: 'purple', role: 'Public order' }, 'P-WV': { icon: 'heart', tone: 'pink', role: 'Support' },
  ARV: { icon: 'shield', tone: 'red', role: 'Armed' }, ATC: { icon: 'car', tone: 'red', role: 'Armed' }, FPC: { icon: 'truck', tone: 'red', role: 'Armed' },
};
export const BLD: Record<string, Meta> = {
  ACRP: { icon: 'cross', tone: 'teal' }, STANDARD: { icon: 'cross', tone: 'blue' }, MRC: { icon: 'cross', tone: 'indigo' },
  HART: { icon: 'flame', tone: 'orange' }, LOGISTICS: { icon: 'box', tone: 'purple' }, EOC: { icon: 'radio', tone: 'red' }, HEMS: { icon: 'plane', tone: 'sky' },
  'ON-CALL FS': { icon: 'flame', tone: 'orange' }, FIRE: { icon: 'flame', tone: 'red' }, COMMAND: { icon: 'star', tone: 'red' }, WATER: { icon: 'droplet', tone: 'sky' },
  TECH: { icon: 'wrench', tone: 'indigo' }, FLG: { icon: 'box', tone: 'purple' }, FCR: { icon: 'radio', tone: 'red' },
  NPS: { icon: 'shield', tone: 'sky' }, POLICE: { icon: 'shield', tone: 'blue' }, 'COMMAND PS': { icon: 'star', tone: 'blue' }, ROADS: { icon: 'car', tone: 'indigo' },
  ARMED: { icon: 'shield', tone: 'red' }, OSB: { icon: 'users', tone: 'purple' }, CUSTODY: { icon: 'lock', tone: 'slate' }, PCR: { icon: 'radio', tone: 'blue' },
};
/** Which service something belongs to. Anything saved before Phase 7 is ambulance. */
export const svcOf = (x: any): string => x?.service || 'ambulance';
export const UPG: Record<string, Meta> = {
  parking: { icon: 'parking', tone: 'slate' }, wash: { icon: 'droplet', tone: 'sky' }, fuel: { icon: 'fuel', tone: 'amber' }, workshop: { icon: 'wrench', tone: 'slate' }, cells: { icon: 'lock', tone: 'slate' },
};
export const HTYPE: Record<string, Meta> = {
  standard: { icon: 'hospital', tone: 'blue' }, trauma: { icon: 'hospital', tone: 'orange' }, major: { icon: 'hospital', tone: 'red' }, specialist: { icon: 'hospital', tone: 'purple' },
};
export const DEPT: Record<string, Meta> = {
  ed: { icon: 'siren', tone: 'red' }, theatres: { icon: 'wrench', tone: 'slate' }, gynae: { icon: 'heart', tone: 'pink' }, urology: { icon: 'droplet', tone: 'sky' },
  delivery: { icon: 'baby', tone: 'pink' }, neurology: { icon: 'brain', tone: 'purple' }, neurosurgery: { icon: 'brain', tone: 'indigo' }, cardiology: { icon: 'heart', tone: 'red' },
  stroke: { icon: 'brain', tone: 'orange' }, paeds: { icon: 'baby', tone: 'teal' }, trauma: { icon: 'wrench', tone: 'orange' }, burns: { icon: 'flame', tone: 'orange' },
  critical: { icon: 'pulse', tone: 'red' }, hasu: { icon: 'brain', tone: 'orange' }, ppci: { icon: 'heart', tone: 'red' }, ent: { icon: 'search', tone: 'teal' },
};
export const CAPM: Record<string, Meta> = {
  ed: { icon: 'siren', tone: 'red' }, paeds: { icon: 'baby', tone: 'teal' }, maternity: { icon: 'baby', tone: 'pink' }, stroke: { icon: 'brain', tone: 'orange' },
  mtc: { icon: 'pulse', tone: 'red' }, tu: { icon: 'wrench', tone: 'orange' }, ppci: { icon: 'heart', tone: 'red' }, miu: { icon: 'plus', tone: 'green' },
};
export const LEVEL: Record<string, string> = { Normal: 'green', Busy: 'amber', 'Under pressure': 'orange', Critical: 'red' };

export const Tile = ({ meta, size = 40 }: { meta: Meta; size?: number }) => (
  <span className={`tile t-${meta.tone}`} style={{ width: size, height: size }}><Icon n={meta.icon} size={Math.round(size * 0.5)} /></span>
);
export const Badge = ({ tone = 'slate', icon, children, title }: { tone?: string; icon?: string; children: any; title?: string }) => (
  <span className={`bdg t-${tone}`} title={title}>{icon && <Icon n={icon} size={11} />}{children}</span>
);
export const statusTone = (st: string) => (['AT POST', 'AVAILABLE', 'CLEAR'].includes(st) ? 'green' : ['END OF SHIFT', 'OOS UNAVAILABLE', 'OOS AVAILABLE'].includes(st) ? 'slate' : st === 'MEAL BREAK' ? 'amber' : st === 'CREW EMERGENCY' ? 'red' : 'blue');
export const Meter = ({ v, label, tone, wide }: { v: number; label?: string; tone?: string; wide?: boolean }) => (
  <span className={wide ? 'meter wide' : 'meter'} title={label}><i className={tone ? `t-${tone}` : v < 25 ? 't-red' : v < 50 ? 't-amber' : 't-green'} style={{ width: Math.max(3, Math.min(100, Math.round(v))) + '%' }} /></span>
);
export const goMap = (act: any, id: string, lat: number, lng: number) => { act({ type: 'MAP_FOCUS', id, lat, lng }); window.location.hash = '#/map'; };

/** The icons a player can choose from for buildings. */
export const ICON_LIBRARY = ['cross', 'building', 'warehouse', 'truck', 'car', 'siren', 'hospital', 'pulse', 'heart', 'shield', 'star', 'flame', 'plane', 'box', 'radio', 'users', 'wrench', 'mountain', 'pin', 'parking', 'fuel', 'droplet', 'brain', 'baby'];
/** Building types a default icon can be set for. 'HOSPITAL' covers every hospital. */
export const BUILDING_TYPES: [string, string][] = [['STANDARD', 'Ambulance Station'], ['ON-CALL FS', 'On-Call Fire Station'], ['FIRE', 'Fire Station'], ['COMMAND', 'Command Fire Station'], ['WATER', 'Water Rescue Station'], ['TECH', 'Technical Rescue Station'], ['FLG', 'Fire Logistics Hub'], ['FCR', 'Fire Control Room'], ['NPS', 'Neighbourhood Police Station'], ['POLICE', 'Police Station'], ['COMMAND PS', 'Command Police Station'], ['ROADS', 'Roads Policing Base'], ['ARMED', 'Armed Response Base'], ['OSB', 'Operational Support Base'], ['CUSTODY', 'Custody Suite'], ['PCR', 'Police Control Room'], ['ACRP', 'Ambulance Community Response Post'], ['MRC', 'Make Ready Centre'], ['HART', 'HART Base'], ['LOGISTICS', 'Logistics Hub'], ['EOC', 'Emergency Operations Centre'], ['HEMS', 'HEMS Base'], ['HOSPITAL', 'Hospital']];
/** The icon the player chose for one building: its own choice first, then the choice for its type. Empty means the standard icon. */
export const chosenIcon = (g: any, b: any, hospital = false): string =>
  g?.settings?.buildingIcons?.[hospital ? 'h:' + (b.id ?? b.name) : b.id] || g?.settings?.buildingTypeIcons?.[hospital ? 'HOSPITAL' : b.code || 'STANDARD'] || '';
/** A building's icon and colour, honouring any icon the player chose in Buildings Management. */
export const bldMeta = (g: any, b: any): Meta => ({ ...(BLD[b.code] || BLD.STANDARD), icon: chosenIcon(g, b) || (BLD[b.code] || BLD.STANDARD).icon });
/** A hospital's tile, honouring any icon the player chose for hospitals. */
export const hospMeta = (g: any, h: any, base: Meta): Meta => ({ ...base, icon: chosenIcon(g, h, true) || base.icon });
