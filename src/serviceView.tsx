import { useEffect, useState } from 'react';
import SVC from './shared/services.json';

// Which service a window is showing. It belongs to the window, not the game, so each screen can show a different service.
const KEY = 'dx.serviceView', EV = 'dx-service-view';
const read = (): string => { try { const v = sessionStorage.getItem(KEY); return v && (SVC.services as any)[v] ? v : 'ambulance'; } catch { return 'ambulance'; } };
export const setService = (s: string) => { try { sessionStorage.setItem(KEY, s); } catch { /* fine */ } window.dispatchEvent(new Event(EV)); };
/** True once the player owns a fire building. Until then the game never mentions another service. */
export const hasFire = (g: any) => !!g?.stations?.some((s: any) => s.service === 'fire');
export const svcOf = (x: any): string => x?.service || 'ambulance';
/** The services the player can switch between: ambulance always, and any other service once a building of it exists. */
export const ownedServices = (g: any): string[] => SVC.order.filter((k) => k === 'ambulance' || !!g?.stations?.some((s: any) => s.service === k));
/** True once the player owns a building of any other service. Until then the game never mentions another one. */
export const hasOther = (g: any) => ownedServices(g).length > 1;

export function useService(g: any): [string, (s: string) => void] {
  const [v, setV] = useState(read);
  useEffect(() => { const f = () => setV(read()); window.addEventListener(EV, f); return () => window.removeEventListener(EV, f); }, []);
  return [ownedServices(g).includes(v) ? v : 'ambulance', setService];
}

/** The small Ambulance / Fire switch in the top bar. Hidden until a fire building exists. */
export function ServiceSwitch({ g }: { g: any }) {
  const [sv] = useService(g);
  if (!hasOther(g)) return null;
  return (
    <div className="seg svcsw" role="tablist" aria-label="Service shown on this screen">
      {ownedServices(g).map((k) => <button key={k} role="tab" aria-selected={sv === k} className={sv === k ? 'on ' + k : k} onClick={() => setService(k)} title={`Show ${(SVC.services as any)[k].name} on this screen`}>{(SVC.services as any)[k].name}</button>)}
    </div>
  );
}

/** The Resources page can show several services at once. Until the player picks, it follows the top-bar switch. */
const RKEY = 'dx.resourceServices', REV = 'dx-resource-services';
const readR = (): string[] | null => { try { const v = JSON.parse(sessionStorage.getItem(RKEY) || 'null'); return Array.isArray(v) && v.length ? v.filter((x: string) => (SVC.services as any)[x]) : null; } catch { return null; } };
export function useResourceServices(g: any): [string[], (s: string) => void] {
  const [sv] = useService(g);
  const [pick, setPick] = useState<string[] | null>(readR);
  useEffect(() => { const f = () => setPick(readR()); window.addEventListener(REV, f); return () => window.removeEventListener(REV, f); }, []);
  const have = ownedServices(g), eff = hasOther(g) ? ((pick && pick.length ? pick : [sv]).filter((x) => have.includes(x))) : ['ambulance'];
  if (!eff.length) eff.push(sv);
  const toggle = (s: string) => {
    const next = eff.includes(s) ? eff.filter((x) => x !== s) : [...eff, s];
    if (!next.length) return;   // always keep one on show
    const ordered = SVC.order.filter((x) => next.includes(x));
    try { if (ordered.length === 1 && ordered[0] === sv) sessionStorage.removeItem(RKEY); else sessionStorage.setItem(RKEY, JSON.stringify(ordered)); } catch { /* fine */ }
    window.dispatchEvent(new Event(REV));
  };
  return [SVC.order.filter((x) => eff.includes(x)), toggle];
}

/** Toggle buttons for the services shown on the Resources page. */
export function ResourceServiceToggle({ g }: { g: any }) {
  const [on, toggle] = useResourceServices(g);
  if (!hasOther(g)) return null;
  return (
    <div className="seg svcsw" role="group" aria-label="Services shown on this page">
      {ownedServices(g).map((k) => <button key={k} aria-pressed={on.includes(k)} className={on.includes(k) ? 'on ' + k : k} onClick={() => toggle(k)} title={`${on.includes(k) ? 'Hide' : 'Show'} ${(SVC.services as any)[k].name} resources`}>{(SVC.services as any)[k].name}</button>)}
    </div>
  );
}
