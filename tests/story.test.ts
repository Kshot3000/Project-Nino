import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { story } from '../src/story';
import type { Building, Listing } from '../src/types';
import { mainWing } from '../src/util';

it('describes every sample home with the floors its measured roof allows', () => {
  let n = 0;
  for (const f of readdirSync('public/data')) {
    const d = JSON.parse(readFileSync(`public/data/${f}`, 'utf8')) as { listings?: Listing[]; buildings: Building[] };
    for (const l of d.listings ?? []) { const b = d.buildings[l.b]!, o = b.o?.[mainWing(b)]; if (!o) continue; n++; expect(story(l, b).headline.startsWith(o[0] > 4.9 ? 'Two' : 'One')).toBe(true); }
  }
  expect(n).toBeGreaterThan(40);
});
