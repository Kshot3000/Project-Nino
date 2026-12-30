import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PlaceData, RegionData } from '../src/types';
import { distance, shortMoney } from '../src/util';
import { Track } from '../src/world/place';

const read = <T>(id: string) => JSON.parse(readFileSync(`public/data/${id}.json`, 'utf8')) as T;
const region = read<RegionData>('region');

describe('town data', () => {
  it('has a neighborhood for every town', () => {
    for (const t of region.towns) expect(region.places.some((p) => p.town === t.name), t.name).toBe(true);
  });
  it('packs six numbers for each building', () => {
    expect(Buffer.from(region.buildings, 'base64').length).toBe(region.count * 12);
  });
});

describe.each(region.places.map((p) => p.id))('%s', (id) => {
  const d = read<PlaceData>(id);
  it('gives every building a finite position and a shape', () => {
    for (const b of d.buildings) {
      expect(Number.isFinite(b.x + b.z + b.r + b.h)).toBe(true);
      expect(b.w?.length || (b.p?.length ?? 0) >= 6).toBeTruthy();
    }
  });
  it('puts sample listings on houses with a front door, and never prints a house number', () => {
    expect(d.listings.length).toBeGreaterThan(4);
    for (const l of d.listings) {
      expect(d.buildings[l.b]!.k).toBe('h');
      expect(d.buildings[l.b]!.d).toBeDefined();
      expect(l.street).not.toMatch(/^\d/);
    }
  });
});

describe('helpers', () => {
  it('follows a street at a steady distance', () => {
    const t = new Track([0, 0, 100, 0, 100, 100]);
    expect(t.length).toBeCloseTo(20);
    expect(t.sample(15)).toMatchObject({ x: 10, z: 5 });
    expect(t.nearest(5, 1)).toMatchObject({ d: 5, off: 1 });
  });
  it('writes prices and distances the way people read them', () => {
    expect(shortMoney(364900)).toBe('$365K');
    expect(shortMoney(1040000)).toBe('$1.04M');
    expect(distance(100)).toBe('350 ft');
    expect(distance(1609.34)).toBe('1.0 mi');
  });
});
