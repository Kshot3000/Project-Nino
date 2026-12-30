import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matches, readFilter, type Home } from '../src/find';
import { daylight, facing, sunAt, sunOn } from '../src/world/sun';

const homes = JSON.parse(readFileSync('public/data/homes.json', 'utf8')) as Home[];
describe('search', () => {
  it('returns every home without a filter, cheapest first', () => { const all = matches(homes, {}); expect(all.length).toBe(homes.length); expect(all[0]!.price).toBe(Math.min(...homes.map((h) => h.price))); });
  it('keeps to beds, price, town and train', () => { const got = matches(homes, readFilter(new URLSearchParams('beds=4&max=600000&near=train&where=palatine'))); for (const h of got) { expect(h.beds).toBeGreaterThanOrEqual(4); expect(h.price).toBeLessThanOrEqual(600000); expect(h.town).toBe('Palatine'); expect(h.near.some((n) => n[0] === 'Metra station' && n[2] < 1207.1)).toBe(true); } });
  it('drops filters it cannot read', () => expect(readFilter({ beds: 'lots', max: -4, where: 7 })).toEqual({}));
});
describe('sun', () => {
  it('rises and sets when it should in Palatine', () => { const [r, s] = daylight('summer'), [wr, ws] = daylight('winter'); expect(r).toBeCloseTo(5.27, 1); expect(s).toBeCloseTo(20.53, 1); expect(wr).toBeCloseTo(7.28, 1); expect(ws).toBeCloseTo(16.38, 1); });
  it('stands due south at midday and in the east in the morning', () => { const [x, y, z] = sunAt('winter', 11.85); expect(Math.abs(x)).toBeLessThan(0.05); expect(z).toBeGreaterThan(0.8); expect(Math.asin(y) * 57.3).toBeCloseTo(24.5, 0); expect(sunAt('summer', 7)[0]).toBeGreaterThan(0.8); });
  it('gives a north wall no winter sun and a south wall all of it', () => { expect(sunOn('winter', 0, -1)).toEqual([]); expect(sunOn('winter', 0, 1)).toHaveLength(1); expect(sunOn('summer', 0, -1)).toHaveLength(2); expect([facing(0, 1), facing(1, 0), facing(0, -1), facing(-1, 0)]).toEqual(['south', 'east', 'north', 'west']); });
});
