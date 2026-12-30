import { expect, it } from 'vitest';
import { streetView } from '../src/streetview';

it('points north, east, south and west by the compass', () => {
  const heading = (dx: number, dz: number) => new URL(streetView(0, 0, dx, dz)).searchParams.get('heading');
  expect([heading(0, -1), heading(1, 0), heading(0, 1), heading(-1, 0)]).toEqual(['0', '90', '180', '270']);
});
it('turns metres back into the place on the map', () => {
  // The centre of Winston Park, from tools/places.json and its data file
  const u = new URL(streetView(-1321.76, -2945, 0, -1)), [lat, lon] = u.searchParams.get('viewpoint')!.split(',').map(Number);
  expect(lat).toBeCloseTo(42.1165, 4); expect(lon).toBeCloseTo(-88.016, 4);
});
