import { useEffect, useState } from 'react';
import SVC from './shared/services.json';

// Which service a window is showing. It belongs to the window, not the game, so each screen can show a different service.
const KEY = 'dx.serviceView', EV = 'dx-service-view';
const read = (): string => { try { const v = sessionStorage.getItem(KEY); return v && (SVC.services as any)[v] ? v : 'ambulance'; } catch { return 'ambulance'; } };
export const setService = (s: string) => { try { sessionStorage.setItem(KEY, s); } catch { /* fine */ } window.dispatchEvent(new Event(EV)); };
/** True once the player owns a fire building. Until then the game never mentions another service. */
export const hasFire = (g: any) => !!g?.stations?.some((s: any) => s.service === 'fire');
export const svcOf = (x: any): string => x?.service || 'ambulance';

export function useService(g: any): [string, (s: string) => void] {
  const [v, setV] = useState(read);
  useEffect(() => { const f = () => setV(read()); window.addEventListener(EV, f); return () => window.removeEventListener(EV, f); }, []);
  return [hasFire(g) ? v : 'ambulance', setService];
}

/** The small Ambulance / Fire switch in the top bar. Hidden until a fire building exists. */
export function ServiceSwitch({ g }: { g: any }) {
  const [sv] = useService(g);
  if (!hasFire(g)) return null;
  return (
    <div className="seg svcsw" role="tablist" aria-label="Service shown on this screen">
      {SVC.order.map((k) => <button key={k} role="tab" aria-selected={sv === k} className={sv === k ? 'on ' + k : k} onClick={() => setService(k)} title={`Show ${(SVC.services as any)[k].name} on this screen`}>{(SVC.services as any)[k].name}</button>)}
    </div>
  );
}
