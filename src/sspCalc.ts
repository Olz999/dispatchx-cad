import CAT from './shared/catalog.json';

export const POST_CODES: string[] = CAT.ssp.posts;
export const COVER = {
  red: { label: 'Uncovered', bg: '#F6CACA', fg: '#7f1d1d', icon: 'warn' },
  yellow: { label: 'En route', bg: '#F8E8B0', fg: '#713f12', icon: 'clock' },
  green: { label: 'Covered', bg: '#CDEBD5', fg: '#14532d', icon: 'ok' },
} as const;
export type CoverKey = keyof typeof COVER;
export const ELIGIBLE = ['CLEAR', 'AVAILABLE', 'AT POST', 'TO POST'];

export function targetFor(g: any, postId: string, level: number) {
  const st = g.stations.find((x: any) => x.id === postId); if (!st) return 0;
  const ssp = g.ssp || { plans: [], targets: {} };
  const plan = ssp.planId && ssp.plans.find((p: any) => p.id === ssp.planId);
  if (plan && Array.isArray(plan.posts) && !plan.posts.includes(postId)) return 0;
  const v = (plan && plan.targets?.[postId]?.[level]) ?? ssp.targets?.[postId]?.[level];
  if (typeof v === 'number') return v;
  return ((CAT.ssp.defaults as any)[st.code] || [0, 0, 0, 0, 0])[level - 1] || 0;
}

/** Coverage worked out from recorded resource status. It never starts anything. */
export function sspPosts(g: any) {
  const level = g.ssp?.demand || 1;
  const off = g.ssp?.disabled || [];
  return g.stations.filter((s: any) => POST_CODES.includes(s.code) && !off.includes(s.id)).map((p: any) => {
    const at = g.resources.filter((r: any) => r.status === 'AT POST' && (r.postId || r.stationId) === p.id);
    const en = g.resources.filter((r: any) => r.status === 'TO POST' && r.dest?.stationId === p.id);
    const cover: CoverKey = at.length ? 'green' : en.length ? 'yellow' : 'red';
    return { ...p, at, en, cover, target: targetFor(g, p.id, level), level };
  });
}
export const isEligible = (r: any) => ELIGIBLE.includes(r.status);

export const demandTone = (lv: number) => (lv >= 4 ? 'bad' : lv === 3 ? 'warn' : 'ok');
