import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Plan, type HomeData, type Spot } from '../src/world/plan';

const data = JSON.parse(readFileSync('public/models/home/walk.json', 'utf8')) as HomeData, all = Object.keys(data.rooms);
const view = (p: Plan, n: string): Spot => { const r = data.rooms[n]!; return p.nearest(r.view[0], r.view[1], r.y > 1 ? 1 : 0)!; };
/** Follows a route in small steps and checks there is room for a person the whole way. */
function walk(p: Plan, from: Spot, to: Spot) {
  const route = p.route(from, to); expect(route).not.toBeNull(); let [x, z, l] = from, top = p.height(x, z, l), rise = 0;
  for (const [u, v] of route!) { const n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 0.05)), x0 = x, z0 = z; for (let i = 1; i <= n; i++) { x = x0 + ((u - x0) * i) / n; z = z0 + ((v - z0) * i) / n; l = p.levelAt(x, z, l); expect(p.fits(x, z, l, 0.75), `${x.toFixed(2)}, ${z.toFixed(2)} on ${l}`).toBe(true); const y = p.height(x, z, l); rise = Math.max(rise, Math.abs(y - top)); top = y; } }
  return { x, z, l, rise };
}

describe('the example home', () => {
  it('can be walked from every room to every other, upstairs too', () => {
    const p = new Plan(data, all);
    for (const a of all) for (const b of all) { if (a === b) continue; const to = view(p, b), end = walk(p, view(p, a), to); expect(Math.hypot(end.x - to[0], end.z - to[1])).toBeLessThan(0.15); expect(end.l).toBe(to[2]); expect(end.rise).toBeLessThan(0.12); }
  });
  it('keeps the stairs closed until the upstairs is there', () => {
    const p = new Plan(data, ['entry', 'living_kitchen', 'dining']); expect(p.stairs).toBeUndefined(); expect(p.fits(1.44, 0, 0)).toBe(false); walk(p, view(p, 'dining'), view(p, 'living_kitchen'));
  });
  it('stops at walls and slides along them', () => {
    const p = new Plan(data, all), at: Spot = [0, 2, 0]; expect(p.slide(at, 0, 3.6)).toEqual([0, 2]); const [x, z] = p.slide([0, 3.2, 0], 0.05, 3.4); expect(z).toBe(3.2); expect(x).toBeCloseTo(0.05);
  });
});
