import { Body, Equator, Horizon, Observer, SearchRiseSet } from 'astronomy-engine';

export type Season = 'summer' | 'fall' | 'winter';
/** One day stands for each season: the longest day, mid October and the shortest day. */
const DAYS: Record<Season, [month: number, day: number, utc: number, name: string]> = { summer: [6, 21, 5, 'June 21'], fall: [10, 15, 5, 'October 15'], winter: [12, 21, 6, 'December 21'] };
const HERE = new Observer(42.1, -88.03, 230), YEAR = new Date().getFullYear(), RAD = Math.PI / 180;
const when = (s: Season, hour: number) => new Date(Date.UTC(YEAR, DAYS[s][0] - 1, DAYS[s][1], 0, Math.round((hour + DAYS[s][2]) * 60)));
export const dayName = (s: Season) => DAYS[s][3];

/** Where the sun is over Palatine, in the site's directions: x east, y up, z south. */
export function sunAt(s: Season, hour: number): [number, number, number] {
  const t = when(s, hour), eq = Equator(Body.Sun, t, HERE, true, true), p = Horizon(t, HERE, eq.ra, eq.dec, 'normal'), c = Math.cos(p.altitude * RAD);
  return [Math.sin(p.azimuth * RAD) * c, Math.sin(p.altitude * RAD), -Math.cos(p.azimuth * RAD) * c];
}
const cache = new Map<Season, [number, number]>();
/** Sunrise and sunset, as hours on the local clock. */
export function daylight(s: Season): [number, number] {
  const got = cache.get(s); if (got) return got; const from = when(s, 0), local = (dir: 1 | -1) => (SearchRiseSet(Body.Sun, HERE, dir, from, 1)!.date.getTime() - from.getTime()) / 36e5, r: [number, number] = [local(1), local(-1)]; cache.set(s, r); return r;
}
/** When direct sun reaches a wall facing (x, z), in local hours. Trees and other houses aren't counted. */
export function sunOn(s: Season, x: number, z: number): [number, number][] {
  const [rise, set] = daylight(s), out: [number, number][] = []; let start: number | null = null; const step = 1 / 12;
  for (let t = rise; t <= set + step; t += step) { const [sx, sy, sz] = sunAt(s, t), on = t <= set && sy > 0.03 && sx * x + sz * z > 0.04; if (on && start === null) start = t; if (!on && start !== null) { if (t - start > 0.4) out.push([start, t - step]); start = null; } }
  return out;
}
export const facing = (x: number, z: number) => ['south', 'southeast', 'east', 'northeast', 'north', 'northwest', 'west', 'southwest'][Math.round(Math.atan2(x, z) / (Math.PI / 4) + 8) % 8]!;
export function clock(hour: number, step = 1): string { const m = Math.round((hour * 60) / step) * step, hh = Math.floor(m / 60) % 24; return `${((hh + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; }
