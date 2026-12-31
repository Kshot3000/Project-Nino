import { describe, expect, it } from 'vitest';
import '../site/assets/value.js';
import { cleanHome, compare, csv, drafts, facts, findHome, followUp, fromCounty, net, newHome, nextSteps, price, priceSay, reach, route, update, wordCheck } from '../show/src/desk/logic.js';

const photo = (id, doors = [], name = '') => ({ id, name, note: '', w: 3, h: 2, doors: doors.map((to) => ({ x: 0.5, y: 0.5, to, say: '' })) });

describe('listing words', () => {
  it('uses only what the agent typed', () => {
    const d = drafts(newHome({ address: '14 Oak St', town: 'Ames', beds: '3', baths: '2', sqft: '1,650', price: '$415,000', features: 'New roof, Fenced yard' }), { name: 'Dana Lee', firm: 'Elm Realty' });
    expect(d.listing).toBe('A 3-bedroom house in Ames with 1,650 square feet and 2 baths. Features: new roof and fenced yard.');
    expect(d.text).toContain('14 Oak St is for sale at $415,000: 3 beds, 2 baths, 1,650 sq ft.'); expect(d.post).toContain('Elm Realty');
  });
  it('still reads well with almost nothing filled in', () => { const d = drafts(newHome()); for (const t of Object.values(d)) { expect(t).not.toMatch(/undefined|NaN|\$0|null/); expect(t.length).toBeGreaterThan(5); } expect(facts(newHome())).toBe(''); });
  it('flags words about who should live there', () => { for (const t of ['Perfect for young families', 'great bachelor pad', 'a safe neighborhood', 'near St. Mary church', 'top-rated schools', 'no children', 'ideal for retirees', 'English-speaking tenants']) expect(wordCheck(t), t).toHaveLength(1); });
  it('leaves ordinary housing words alone', () => { for (const t of ['family room with a fireplace', 'walking distance to the bus stop', 'mother-in-law suite', 'white kitchen', 'black granite', 'great for storage', 'single-family house', 'quiet street', 'near Church Street', 'safe in the closet', 'exclusive listing']) expect(wordCheck(t), t).toEqual([]); });
});

describe('offers', () => {
  const h = newHome({ fee: '5', costs: '2', owed: '100000' });
  it('works out what the seller keeps', () => { expect(net({ price: '500,000', credit: '5000' }, h)).toBe(500000 - 5000 - 35000 - 100000); expect(net({ price: '100000' }, newHome({ fee: '0', costs: '0' }))).toBe(100000); expect(net({ price: '100000' }, newHome())).toBe(93000); });
  it('shows that the highest price is not always the most money or the surest', () => {
    const L = compare({ ...h, offers: [{ from: 'A', price: '510000', credit: '20000', pay: 'Loan', inspect: true, appraise: true, close: '2027-03-01' }, { from: 'B', price: '495000', pay: 'Cash', close: '2027-02-01' }] });
    expect(L[0].from).toBe('B'); expect(L[0].best).toEqual(['Seller keeps the most', 'Closes first', 'Fewest things to go wrong']); expect(L[1].best).toEqual([]); expect(L[1].risks).toHaveLength(4);
  });
  it('gives no prize for a tie, a missing date or a lone offer', () => { const same = { price: '1000', pay: 'Cash' }; expect(compare({ ...h, offers: [{ ...same }, { ...same }] }).flatMap((o) => o.best)).toEqual([]); expect(compare({ ...h, offers: [same] })[0].best).toEqual([]); });
});

describe('visitors', () => {
  const v = { name: 'Sam Ortiz', contact: '555 010 7788', ok: true, liked: ['Kitchen'], feel: 'love', note: 'Loved the light' };
  it('writes a follow-up that respects a visitor’s own agent', () => { const h = newHome({ address: '14 Oak St' }); expect(followUp(v, h, { name: 'Dana' })).toContain('Hi Sam, it’s Dana'); expect(followUp(v, h)).toContain('see it again'); expect(followUp({ ...v, agent: true }, h)).not.toContain('see it again'); });
  it('knows a phone from an email', () => { expect(reach(v)).toBe('phone'); expect(reach({ contact: 'sam@example.com' })).toBe('email'); expect(reach({ contact: 'later' })).toBe(''); });
  it('never puts names or contact details in the seller’s update', () => { const u = JSON.stringify(update(newHome({ visitors: [v] }))); expect(u).not.toMatch(/Sam|Ortiz|7788/); expect(u).toContain('Loved the light'); expect(u).toContain('the kitchen (1)'); });
  it('keeps formulas out of the spreadsheet', () => { const t = csv(newHome({ visitors: [{ ...v, name: '=HYPERLINK("x")', contact: '+1 555 010 7788' }] })); expect(t).toContain(`"'=HYPERLINK(""x"")"`); expect(t).toContain('"+1 555 010 7788"'); });
  it('asks for a follow-up only when the visitor agreed', () => { const say = (o) => nextSteps(newHome({ visitors: [{ ...v, ...o }] })).some((s) => s.tab === 'open'); expect(say({})).toBe(true); expect(say({ ok: false })).toBe(false); expect(say({ told: true })).toBe(false); });
});

describe('walk-through', () => {
  it('goes through the doorways in order', () => expect(route([photo('a', ['c']), photo('b'), photo('c', ['a', 'd']), photo('d')])).toEqual(['a', 'c', 'd', 'b']));
  it('counts only photos nobody can walk to', () => { const h = newHome({ photos: [photo('a', ['b']), photo('b'), photo('c')] }); expect(nextSteps(h).map((s) => s.say)).toContain('Join 1 photo to the walk-through'); });
  it('drops anything odd from a saved copy', () => { const h = cleanHome({ address: { x: 1 }, price: 5, photos: [{ ...photo('a', ['gone', 'b']) }, photo('b'), { id: '<b>' }, null], offers: 'no', evil: 1 }); expect(h.address).toBe(''); expect(h.price).toBe('5'); expect(h.photos.map((p) => p.id)).toEqual(['a', 'b']); expect(h.photos[0].doors.map((d) => d.to)).toEqual(['b']); expect(h).not.toHaveProperty('evil'); expect(h.offers).toEqual([]); expect(cleanHome(null)).toBe(null); });
});

describe('price', () => {
  const rec = (a, size, sales, x = 0) => [a, 0, 1960, size, 3, 2, '1 Story', x, 0, sales], me = rec('9 North Elm Street', 1500, []);
  const homes = [me, rec('1 Elm St', 1400, [['2026-02', 401000]], 10), rec('2 Elm St', 1650, [['2025-07', 455000]], 20), rec('3 Elm St', 1500, [['2024-11', 372000]], 30), rec('4 Elm St', 1300, [['2026-09', 390000]], 40), rec('5 Elm St', 1700, [['2025-12', 467000]], 50)], V = globalThis.homeValue, now = 2027 * 12 + 1, near = V.similar(me, homes, now, 8);
  const h = newHome({ sqft: '1500', comps: near.map(fromCounty) });
  it('agrees with the main site’s method, which was tested on past sales', () => { const { low, mid, high } = price(h, '2027-01'); expect(near).toHaveLength(5); expect({ low, mid, high }).toEqual(V.range(me, near, now)); });
  it('leaves out unticked sales and waits for four', () => { const c = h.comps.map((x, i) => ({ ...x, on: i < 3 })); const r = price({ ...h, comps: c }, '2027-01'); expect(r.used).toBe(3); expect(r.mid).toBeUndefined(); expect(priceSay(r, 5)).toBe(''); });
  it('ignores a sale with no price or month, and does not discount a future one', () => { expect(price({ ...h, comps: [{ price: '', sold: '2026-01', on: true }, { price: '5', sold: '', on: true }] }, '2027-01').used).toBe(0); expect(price({ ...h, comps: [{ price: '100', sold: '2028-01', sqft: '1500', on: true }] }, '2027-01').all[0].value).toBe(100); });
  it('says where the asking price sits', () => { const r = { low: 400000, mid: 420000, high: 440000 }; expect(priceSay(r, 450000)).toContain('$10,000 above'); expect(priceSay(r, 390000)).toContain('$10,000 below'); expect(priceSay(r, 440000)).toContain('inside'); });
  it('finds an address however it is written', () => { const d = { homes }; for (const q of ['9 n elm', '9 Elm St', '9 North Elm Street', '9 elm street']) expect(findHome(d, q).map((r) => r[0]), q).toEqual(['9 North Elm Street']); expect(findHome(d, 'elm')).toEqual([]); expect(findHome(d, '9 oak')).toEqual([]); });
  it('keeps sales in a saved copy', () => { const c = cleanHome(JSON.parse(JSON.stringify(h))); expect(c.comps).toEqual(h.comps); });
});
