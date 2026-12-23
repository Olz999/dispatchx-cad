import { Icon } from '../ui';
import { set, Toggle, Card } from './sx';
export const ACCESS_DEF = { reduceMotion: false, noFlash: false, largeTargets: false, strongFocus: false };

export function Accessibility({ g }: any) {
  const a = { ...ACCESS_DEF, ...(g.settings.access || {}) };
  const up = (p: any) => set({ access: { ...a, ...p } });
  return (<>
    <Card icon="pulse" title="Motion and flashing">
      <Toggle label="Reduce motion" hint="Turns off animations and pulsing rows and map markers." on={a.reduceMotion} onChange={(v: boolean) => up({ reduceMotion: v })} />
      <Toggle label="Stop flashing" hint="Crew Emergency rows and Clear rows stay a solid colour instead of flashing." on={a.noFlash} onChange={(v: boolean) => up({ noFlash: v })} />
    </Card>
    <Card icon="user" title="Easier to click and see">
      <Toggle label="Larger click targets" hint="Taller buttons and table rows." on={a.largeTargets} onChange={(v: boolean) => up({ largeTargets: v })} />
      <Toggle label="Stronger keyboard focus outline" hint="A thick, high-contrast outline on whichever control has focus." on={a.strongFocus} onChange={(v: boolean) => up({ strongFocus: v })} />
      <p className="sub">Text size and High Contrast colour themes are in Appearance. Status and coverage colours always carry a text label too.</p>
    </Card>
  </>);
}
