import { useEffect } from 'react';
import { resolveSettings, onAccent } from './themes';

export const ACCENTS = ['#4f8cff', '#7c3aed', '#2dd4bf', '#16a34a', '#d97706', '#dc2626', '#db2777', '#94a3b8'];

/** Writes the saved layout and colour choices onto the page as CSS variables. */
export function applyTheme(settings: any, sysDark: boolean, root: HTMLElement = document.documentElement) {
  const { layoutId, palId, pal, lay, accent } = resolveSettings(settings, sysDark);
  const set = (k: string, v: string) => root.style.setProperty(k, v);
  root.dataset.theme = pal.dark ? 'dark' : 'light';
  root.dataset.palette = palId;
  root.dataset.layout = layoutId;
  root.dataset.contrast = pal.contrast ? '1' : '0';
  root.dataset.mapdark = settings.mapDarkTiles ? '1' : '0';
  const ac = settings.access || {};
  root.dataset.crewFlash = (settings.dispatch?.crewFlash === false) ? '0' : '1';
  root.dataset.reduceMotion = ac.reduceMotion ? '1' : '0'; root.dataset.noFlash = ac.noFlash ? '1' : '0'; root.dataset.bigTargets = ac.largeTargets ? '1' : '0'; root.dataset.strongFocus = ac.strongFocus ? '1' : '0';
  for (const k of ['bg', 'panel', 'panel2', 'line', 'text', 'muted'] as const) set('--' + k, pal[k]);
  set('--accent', accent); set('--onacc', onAccent(accent));
  set('--atpost', pal.dark ? (pal.contrast ? '#3a3300' : '#3a3512') : '#fdf6c3'); set('--topost', pal.dark ? (pal.contrast ? '#ffdd00' : '#b39b00') : '#ffdd00');
  set('--pad', lay.pad + 'px'); set('--rowpad', lay.rowPad + 'px'); set('--r', lay.radius + 'px'); set('--fs', lay.fs + 'px'); set('--ctl', lay.ctl + 'px');
}

export function useTheme(settings: any) {
  const key = settings ? JSON.stringify([settings.theme, settings.colour, settings.layout, settings.density, settings.layoutCustom, settings.fontSize, settings.accent, settings.mapDarkTiles, settings.access, settings.dispatch?.crewFlash]) : '';
  useEffect(() => {
    if (!settings) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => applyTheme(settings, mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [key]);
}
