import { describe, expect, it } from 'vitest';
import '../site/assets/value.js';
import { cleanHome, cleanPeople, compare, csv, drafts, facts, findHome, followUp, fromCounty, net, newHome, nextMessage, nextSteps, price, priceFor, priceSay, sheet, costsPct, queue, reach, route, today, update, waiting, wordCheck } from '../show/src/desk/logic.js';
import { monthly, visitDays, visitNote } from '../show/src/desk/buyer.js';
import buyerText from '../show/src/desk/buyer.js?raw';
import walkText from '../show/src/desk/flat-walk.js?raw';
import { homePage } from '../show/src/desk/share.js';
import * as T from '../show/src/desk/times.js';
import { cleanFix, curves, grow, moveSpot, NONE, plainFix, suggest, tone } from '../show/src/desk/light.js';
import * as S from '../show/src/desk/steps.js';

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

describe('follow-ups', () => {
  const v = (o) => ({ id: 'x', at: '2026-12-26T13:00', name: 'Sam Ortiz', contact: '555 010 7788', ok: true, told: false, due: '', liked: [], note: '', ...o }), day = '2026-12-31', h = newHome({ address: '14 Oak St' });
  it('knows who is waiting', () => { expect(waiting(v(), day)).toBe('now'); expect(waiting(v({ told: true }), day)).toBe(''); expect(waiting(v({ told: true, due: '2026-12-31' }), day)).toBe('now'); expect(waiting(v({ told: true, due: '2027-01-01' }), day)).toBe('later'); });
  it('never brings up someone who said no or left no way to reach them', () => { expect(waiting(v({ ok: false, due: day }), day)).toBe(''); expect(waiting(v({ contact: 'none' }), day)).toBe(''); });
  it('puts the keenest first and people with an agent after them', () => { const a = { ...h, visitors: [v({ name: 'maybe', feel: 'maybe' }), v({ name: 'agent', feel: 'love', agent: true }), v({ name: 'later', told: true, due: '2027-01-03' })] }, b = { ...h, visitors: [v({ name: 'love', feel: 'love' })] }; expect(queue([a, b], [v({ name: 'call', due: day })], day).map((x) => x.v.name)).toEqual(['love', 'maybe', 'call', 'agent', 'later']); });
  it('says something new the second time', () => { const t = v({ told: true }); expect(nextMessage(v(), h)).toContain('Thank you for coming'); expect(nextMessage(t, { ...h, status: 'New price', price: '400000' })).toContain('now $400,000'); expect(nextMessage(t, { ...h, status: 'Sold' })).toContain('14 Oak St is sold now'); expect(nextMessage(t, h)).toContain('check in about 14 Oak St'); expect(nextMessage(v(), null, { name: 'Dana' })).toContain('it’s Dana'); });
  it('keeps someone who called apart from the open house', () => { const c = v({ home: 'h1' }), home = { ...h, id: 'h1' }; expect(queue([home], [c], day)[0].h).toBe(home); expect(nextMessage(c, home)).toContain('good to hear from you about 14 Oak St'); expect(update(home).figures).toEqual([]); expect(queue([], [c], day)[0].h).toBe(null); });
  it('counts days on the realtor’s calendar', () => { expect(today(1, new Date(2026, 11, 31, 23, 30))).toBe('2027-01-01'); expect(today(30, new Date(2027, 0, 31))).toBe('2027-03-02'); });
  it('cleans people from a saved copy', () => { const [p] = cleanPeople([{ id: '<i>', name: 5, due: 'soon', ok: 1 }, 7]); expect(p).toMatchObject({ id: 'i', name: '', due: '', ok: true, liked: [] }); expect(cleanPeople('x')).toEqual([]); });
});

describe('the page buyers get', () => {
  const agent = { name: 'Dana Lee', firm: 'Elm Realty', phone: '(555) 010-0100', email: 'dana@example.com' }, h = { ...newHome({ address: '14 Oak St', price: '400000', tax: '7,200', hoa: '150' }), words: {} };
  it('works out a month', () => { const m = monthly({ price: '$400,000', down: '20', rate: '6', tax: '7,200', fee: '150', insurance: '1200' }); expect(m.loan).toBe(320000); expect(m.parts).toEqual([['Loan', 1919], ['Property tax', 600], ['Association fee', 150], ['Home insurance', 100]]); expect(m.total).toBe(2769); expect(monthly({ price: 360000, down: '0', rate: '0' }).total).toBe(1000); expect(monthly({ price: 360000, down: '100', rate: '6' }).total).toBe(0); });
  it('says nothing about a loan until the buyer types one', () => { for (const x of [{}, { down: '20' }, { rate: '6' }, { down: '120', rate: '6' }, { down: '20', rate: '65' }]) expect(monthly({ price: 400000, ...x })).toBe(null); expect(monthly({ price: '', down: '20', rate: '6' })).toBe(null); const page = homePage(h, [], agent, '#1f4b3a'); expect(page).toContain('name="rate" inputmode="decimal" autocomplete="off">'); });
  it('writes the visit request', () => { expect(visitNote({ host: 'Dana Lee', who: 'Sam', home: '14 Oak St', day: 'Saturday, January 2', time: 'morning', ask: 'How old is the roof?' })).toBe('Hi Dana, this is Sam. I’d like to see 14 Oak St on Saturday, January 2, in the morning. Does that work? How old is the roof?'); expect(visitNote({})).toBe('Hi. I’d like to see the home. When could I come by?'); expect(visitNote({ home: 'it', time: 'evening' })).toContain('see it, any day in the evening.'); });
  it('offers days from tomorrow, across a new year', () => { const d = visitDays(new Date(2026, 11, 31, 23, 30), 2); expect(d).toEqual(['Friday, January 1', 'Saturday, January 2']); });
  it('shows only ways to reach the agent that exist', () => { const p = homePage(h, [], agent, ''); expect(p).toContain('id="bytext"'); expect(p).toContain('id="bymail"'); const q = homePage(h, [], { name: 'Dana' }, ''); expect(q).not.toContain('id="visit"'); expect(homePage(h, [], { ...agent, phone: '', email: 'a@b.co?bcc=x@y.z' }, '')).not.toContain('id="visit"'); const s = homePage({ ...h, status: 'Sold' }, [], agent, ''); expect(s).not.toContain('id="cost"'); expect(s).not.toContain('id="visit"'); });
  it('stays one file: no imports, and nothing that ends the script early', () => { for (const t of [buyerText, walkText]) { expect(t).not.toMatch(/^import /m); expect(t).not.toMatch(/<\/script|<!--/i); } const names = (t) => [...t.matchAll(/^(?:export )?(?:const|let|function|class) (\w+)/gm)].map((m) => m[1]); expect(names(buyerText).filter((n) => names(walkText).includes(n))).toEqual([]); const evil = homePage({ ...h, address: '</script><script>x()' }, [], { ...agent, name: '"><img src=x>' }, ''); expect(evil.match(/<script/g)).toHaveLength(1); expect(evil).not.toContain('<img src=x>'); });
});

describe('showings', () => {
  const now = new Date(2026, 11, 31, 16, 0), v = (o) => T.newVisit({ id: 'a1', home: 'h1', day: '2027-01-02', time: '14:00', mins: 30, name: 'Sam Ortiz', contact: '(555) 010-7788', ...o }), homes = [{ id: 'h1', address: '14 Oak St', town: 'Ames' }];
  it('sorts what is ahead, over and finished', () => { const P = T.plan([v({ id: 'c', time: '15:00' }), v({ id: 'b' }), v({ id: 'd', day: '2026-12-31', time: '15:45' }), v({ id: 'e', day: '2026-12-31', time: '15:00' }), v({ id: 'f', day: '2026-12-01', feel: 'love' })], now); expect(P.days.map((d) => d.list.map((x) => x.id))).toEqual([['d'], ['b', 'c']]); expect(P.over.map((x) => x.id)).toEqual(['e']); expect(P.done.map((x) => x.id)).toEqual(['f']); });
  it('notices two showings at the same time, not back to back', () => { expect(T.clashes(v(), [v(), v({ id: 'b', time: '14:15' }), v({ id: 'c', time: '14:30' }), v({ id: 'd', time: '13:30' }), v({ id: 'e', time: '13:45' })]).map((x) => x.id)).toEqual(['b', 'e']); });
  it('names days and times the way people say them', () => { expect(['00:05', '12:00', '13:30'].map(T.clock)).toEqual(['12:05 AM', '12:00 PM', '1:30 PM']); expect(['2026-12-31', '2027-01-01', '2027-01-02'].map((d) => T.dayName(d, now))).toEqual(['Today', 'Tomorrow', 'Saturday, January 2']); });
  it('writes the messages', () => { expect(T.sureNote(v(), '14 Oak St', { name: 'Dana Lee', phone: '555 010 0100' }, now)).toBe('Hi Sam, it’s Dana Lee. Your visit to 14 Oak St is on Saturday, January 2 at 2:00 PM. If anything changes, call or text me at 555 010 0100.'); expect(T.sureNote(v({ day: '2027-01-01' }), '', {}, now)).toContain('to the home is tomorrow at 2:00 PM'); expect(T.askNote(v({ agent: true }), 'x')).toContain('your buyer'); });
  it('makes a calendar file that calendars accept', () => {
    const f = T.calendar([v({ note: 'Gate code 12; dogs, two\nBack door \\ side', name: 'Zoë Ōkami with a very long name that goes on and on so that the line must fold' })], homes, now), lines = f.split('\r\n');
    expect(f.endsWith('END:VCALENDAR\r\n')).toBe(true); expect(f.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/); for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    const open = f.replace(/\r\n /g, ''); expect(open).toContain('LOCATION:14 Oak St\\, Ames'); expect(open).toContain('Gate code 12\\; dogs\\, two\\nBack door \\\\ side'); expect(open).toContain('Zoë Ōkami');
    const at = /DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)00Z/.exec(open); expect(Date.UTC(at[1], at[2] - 1, at[3], at[4], at[5])).toBe(+new Date(2027, 0, 2, 14, 0)); expect(open.match(/^BEGIN:/gm).length).toBe(open.match(/^END:/gm).length);
  });
  it('links to Google with the same time and every stop', () => { const g = new URL(T.googleDay(v(), homes)); expect(g.searchParams.get('location')).toBe('14 Oak St, Ames'); expect(g.searchParams.get('dates')).toMatch(/^\d{8}T\d{6}Z\/\d{8}T\d{6}Z$/); const d = new URL(T.directions([v(), v({ home: '', place: '3 Elm & Main' }), v({ home: '', place: '9 Fir' })], homes)); expect(d.searchParams.get('destination')).toBe('9 Fir'); expect(d.searchParams.get('waypoints')).toBe('14 Oak St, Ames|3 Elm & Main'); expect(T.directions([v({ home: '' })], homes)).toBe(''); });
  it('tells the seller what was said and never who said it', () => { const s = T.shown([v({ feel: 'love', word: 'Great light' }), v({ feel: 'away', word: 'no' }), v({ home: 'h2', feel: 'no', word: 'other' }), v()], 'h1'), u = update(newHome({ showings: '6' }), s); expect(u.figures).toEqual([[7, 'private showings']]); expect(u.comments).toEqual(['Great light']); expect(JSON.stringify(u)).not.toMatch(/Sam|7788/); });
  it('puts someone on the follow-up list once, and never someone who asked to stop', () => { const p = []; T.remember(v({ feel: 'maybe' }), p, 'n1'); T.remember(v({ feel: 'love', contact: '555 010 7788' }), p, 'n2'); expect(p).toHaveLength(1); expect(p[0]).toMatchObject({ feel: 'love', due: today(1), home: 'h1' }); p[0].ok = false; expect(T.remember(v({ feel: 'love' }), p, 'n3')).toBe(null); expect(p[0].ok).toBe(false); expect(T.remember(v({ contact: '' }), p, 'n4')).toBe(null); });
  it('keeps only sound showings from a saved copy', () => { expect(T.cleanVisits([null, { day: 'x' }, { ...v(), day: '2027-13-45' }, { ...v(), mins: 'x', feel: 'zzz', extra: 1 }])).toEqual([v()]); expect(T.cleanVisits('no')).toEqual([]); });
});

describe('photo touch-ups', () => {
  const shot = (f, n = 4000) => { const px = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) px.set([...f(i / n), 255], i * 4); return px; }, median = (px) => { const a = []; for (let i = 0; i < px.length; i += 4) a.push(px[i + 1]); return a.sort((x, y) => x - y)[a.length >> 1]; }, cast = (px) => { let r = 0, b = 0; for (let i = 0; i < px.length; i += 4) { r += px[i]; b += px[i + 2]; } return r / b; };
  it('changes nothing when nothing is asked', () => { for (const c of curves(NONE)) expect([...c]).toEqual(Array.from({ length: 256 }, (_, i) => i)); expect(plainFix(NONE)).toBe(true); expect(plainFix({ ...NONE, tilt: 0.5 })).toBe(false); });
  it('keeps black black, white white and every step in order', () => { for (const f of [{ light: 100, depth: 100 }, { light: -100, depth: -100 }, { light: 60, depth: 40 }]) for (const c of curves(f)) { expect(c[0]).toBe(0); expect(c[255]).toBe(255); for (let i = 1; i < 256; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]); } });
  it('brightens a dark room and leaves a good photo nearly alone', () => { const dark = shot((t) => { const v = 10 + t * 110; return [v, v, v]; }), was = median(dark), fix = suggest(dark); expect(fix.light).toBeGreaterThan(20); expect(median(tone(dark, fix))).toBeGreaterThan(was + 25); const good = suggest(shot((t) => { const v = 4 + t * 248; return [v, v, v]; })); expect(Math.abs(good.light) + Math.abs(good.warm) + good.depth).toBeLessThan(8); });
  it('takes the yellow out of lamp light, but not all of it', () => { const yellow = shot((t) => { const v = 60 + t * 150; return [v * 1.08, v, v * 0.86]; }), was = cast(yellow), fix = suggest(yellow); expect(fix.warm).toBeLessThan(0); const now = cast(tone(yellow, { ...NONE, warm: fix.warm })); expect(now).toBeLessThan(was - 0.05); expect(now).toBeGreaterThan(1); });
  it('does not take strong colors for bad light', () => { expect(suggest(shot(() => [40, 160, 50])).warm).toBe(0); expect(suggest(new Uint8ClampedArray(0))).toEqual(NONE); });
  it('keeps doorways on their doors when a photo is leveled, there and back', () => { const p = { x: 0.7, y: 0.4 }, q = moveSpot(p, 0, 4, 1600, 1066); expect(q).not.toEqual(p); const r = moveSpot(q, 4, 0, 1600, 1066); expect(r.x).toBeCloseTo(p.x, 3); expect(r.y).toBeCloseTo(p.y, 3); expect(moveSpot({ x: 0.5, y: 0.5 }, 0, 9, 3, 2)).toEqual({ x: 0.5, y: 0.5 }); expect(grow(0, 3, 2)).toBe(1); });
  it('reads only sound settings', () => { expect(cleanFix({ light: 999, warm: 'x', tilt: -50 })).toEqual({ light: 100, warm: 0, depth: 0, tilt: -10 }); });
});

describe('the plan from listing to closing', () => {
  const day = '2027-01-04', home = (p, o) => ({ ...newHome({ id: 'h1', address: '14 Oak St, Unit 2', ...o }), plan: { ...S.newPlan(), ...p } }), keys = (L) => L.map((s) => s.key);
  it('counts days across months, years and weekends', () => { expect(S.shift('2026-12-31', 1)).toBe('2027-01-01'); expect(S.shift('2027-03-01', -1)).toBe('2027-02-28'); expect(S.shift('2027-03-13', 2)).toBe('2027-03-15'); expect(S.workdays('2027-01-07', 5)).toBe('2027-01-14'); expect(S.workdays('2027-01-09', 1)).toBe('2027-01-11'); });
  it('shows steps only for dates that are known, in order', () => { expect(S.steps(home({}))).toEqual([]); const L = S.steps(home({ signed: day, close: '2027-02-15' })); expect(keys(L)).not.toContain('photos'); expect(L.map((s) => s.due)).toEqual([...L.map((s) => s.due)].sort()); expect(L.find((s) => s.key === 'review').due).toBe('2027-01-11'); expect(L.find((s) => s.key === 'walk').due).toBe('2027-02-14'); });
  it('leaves out what does not apply', () => { expect(keys(S.steps(home({ live: day })))).toContain('lead'); expect(keys(S.steps(home({ live: day }, { year: '1965' })))).toContain('lead'); expect(keys(S.steps(home({ live: day }, { year: '1978' })))).not.toContain('lead'); const cash = keys(S.steps(home({ close: '2027-02-15', offer: 'o1' }, { offers: [{ id: 'o1', pay: 'Cash' }] }))); for (const k of ['loan', 'value', 'figures']) expect(cash).not.toContain(k); expect(cash).toContain('walk'); });
  it('keeps changed dates, own steps and finished ones', () => { const h = home({ live: day, moved: { photos: '2027-01-02' }, done: ['words', 'x1'], off: ['tidy'], own: [{ id: 'x1', say: 'Sign', due: '2027-01-20' }] }), g = S.sorted(h, day); expect(g.all.find((s) => s.key === 'photos').due).toBe('2027-01-02'); expect(keys(g.all)).not.toContain('tidy'); expect(keys(g.done)).toEqual(['words', 'x1']); expect(keys(g.late)).toContain('photos'); expect(keys(g.now)).toEqual(['list', 'update']); expect(S.dueCount(h, day)).toBe(g.late.length + 1); });
  it('starts the closing dates from an accepted offer', () => { const p = S.accepted({ ...S.newPlan(), live: day, close: '2027-03-01', moved: { photos: day, walk: day } }, { id: 'o1', close: '' }, day); expect(p).toMatchObject({ offer: 'o1', signed: day, close: '2027-03-01', moved: { photos: day } }); expect(p.moved.walk).toBeUndefined(); expect(S.accepted(S.newPlan(), { id: 'o1', close: '2027-02-15' }, day).close).toBe('2027-02-15'); });
  it('tells the seller only what concerns them and is still ahead', () => { const t = S.sellerDates(home({ live: '2026-12-01', signed: day, close: '2027-02-15' }), { name: 'Dana Lee' }, day); expect(t).toContain('Mon, Feb 15: Closing day'); expect(t).not.toMatch(/review\.|Ask the seller|photos|payoff/); expect(S.sellerDates(home({}), {}, day)).toBe(''); });
  it('makes a calendar file with whole days', () => { const f = S.datesFile(home({ close: '2027-02-28', done: ['walk'] }), new Date(2027, 0, 4)), open = f.replace(/\r\n /g, ''); expect(open).toContain('DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301'); expect(open).toContain('Closing day (14 Oak St\\, Unit 2)'); expect(open).not.toContain('walk-through'); for (const l of f.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75); });
  it('reads only sound plans from a saved copy', () => { expect(S.cleanPlan('x')).toEqual(S.newPlan()); expect(S.cleanPlan({ live: '2027-99-01', close: day, done: ['a', 'a', 5, '<b>'], moved: { photos: day, evil: day, walk: 'x' }, own: [{ id: 'o', say: 'Hi', due: day, z: 1 }, { id: 'p', say: '', due: day }, null] })).toEqual({ ...S.newPlan(), close: day, done: ['a', 'b'], moved: { photos: day }, own: [{ id: 'o', say: 'Hi', due: day }] }); });
});

describe('the net sheet', () => {
  const h = newHome({ fee: '5', owed: '100000', tax: '12,000', itemized: true, items: { title: '2,000', lawyer: '700', stamps: '1.50', months: '14', other: '' } });
  it('takes every line off the price', () => { const s = sheet(400000, h); expect(s.lines).toEqual([['Agent fees', 20000], ['Title insurance and closing', 2000], ['Lawyer', 700], ['Transfer tax', 600], ['Property tax credit', 14000], ['Loan payoff', 100000]]); expect(s.net).toBe(262700); });
  it('agrees with offers, whichever way costs are entered', () => { expect(net({ price: '400,000', credit: '5000' }, h)).toBe(257700); expect(net({ price: '400000' }, newHome({ fee: '5', costs: '2' }))).toBe(sheet(400000, newHome({ fee: '5', costs: '2' })).net); expect(sheet(400000, { ...h, itemized: false }).lines[1]).toEqual(['Closing costs', 8000]); });
  it('works backward to a price', () => { for (const x of [h, newHome(), newHome({ owed: '90000' })]) { const p = priceFor(250000, x); expect(p % 500).toBe(0); expect(sheet(p, x).net).toBeGreaterThanOrEqual(250000); expect(sheet(p - 500, x).net).toBeLessThan(250000); } expect(priceFor(0, h)).toBe(0); expect(priceFor(1000, newHome({ fee: '60', costs: '50' }))).toBe(0); });
  it('hands the presentation one percentage', () => { expect(costsPct(h, 400000)).toBe('4.33'); expect(costsPct(newHome({ costs: '2' }), 400000)).toBe('2'); });
  it('survives a saved copy', () => { const c = cleanHome(JSON.parse(JSON.stringify({ ...h, items: { ...h.items, evil: 'x', other: { a: 1 } }, tries: { a: '390000', z: 1 } }))); expect(c.itemized).toBe(true); expect(c.items).toEqual({ title: '2,000', lawyer: '700', stamps: '1.50', months: '14' }); expect(c.tries).toEqual({ a: '390000' }); expect(newHome().items).not.toBe(newHome().items); });
});
