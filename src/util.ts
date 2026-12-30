import type { Building } from './types';

/** Small seeded generator, so every visitor sees the same neighborhood. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const money = (n: number) => '$' + n.toLocaleString('en-US');
export const shortMoney = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`);
/** Distances people here think in: feet up to a quarter mile, then miles. */
export const distance = (m: number) => (m < 400 ? `${Math.round((m * 3.281) / 50) * 50} ft` : `${(m / 1609.34).toFixed(1)} mi`);

/** The number of a house's largest wing. */
export function mainWing(b: Building) { const areas = b.w!.map((w) => (w[2] - w[0]) * (w[3] - w[1])); return areas.indexOf(Math.max(...areas)); }
/** Two floors or one? Measured from the eave of the main wing where the lidar has it. The drawn house and its description both use this. */
export function twoStory(b: Building) { const o = b.w && b.o?.[mainWing(b)]; return o ? o[0] > 4.9 : b.h > 5.7; }
