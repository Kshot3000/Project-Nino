import { expect, it } from 'vitest';
import { describe as say } from '../src/find';
import { Interest } from '../src/interest';

it('puts the home with the most time first and skips a quick glance', () => {
  const i = new Interest(); i.open('A'); i.tick(1); i.open('B'); i.tick(130); i.room('Kitchen'); i.open('C'); i.tick(20); i.open('B'); i.toured();
  i.search(say({ beds: 4, max: 700000, near: 'train' }));
  expect(i.lines()).toEqual(['B: 2 min, opened 2 times, finished the tour, looked at the kitchen', 'C: under a minute', 'Searched for 4+ bedrooms, up to $700K, near the train']);
});
it('counts nothing after leaving a home', () => { const i = new Interest(); i.open('A'); i.leave(); i.tick(500); expect(i.lines()).toEqual([]); });
