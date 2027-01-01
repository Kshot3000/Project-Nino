// The thinking behind a home's plan: what to do from the listing agreement to the closing, and when. No page code, so tests/desk.test.mjs can check it.
// The days are common starting points, never rules. Each contract and state sets its own, so every date can be changed.
import { num, today } from './logic.js';
import { line, mark, stamp } from './times.js';
const good = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? '') && !Number.isNaN(+new Date(`${d}T12:00`));
export const shift = (day, n) => { const d = new Date(`${day}T12:00`); return today(n, d); };
/** The same number of days ahead, without Saturdays and Sundays. Public holidays aren't known here. */
export const workdays = (day, n) => { let d = day; while (n > 0) { d = shift(d, 1); if (![0, 6].includes(new Date(`${d}T12:00`).getDay())) n--; } return d; };

// key, words, the date it counts from, days from it, and whether the seller's copy shows it
const STEPS = [
  ['agree', 'Sign the listing agreement', 'live', -14], ['forms', 'Get the seller’s disclosure forms filled in', 'live', -10, 1], ['lead', 'Add the lead paint form, needed for homes built before 1978', 'live', -10, 1], ['tidy', 'Finish small repairs and clear the rooms', 'live', -6, 1], ['photos', 'Take the photos', 'live', -5, 1], ['words', 'Check the listing words and the price', 'live', -2], ['list', 'Put the home on the market', 'live', 0, 1], ['update', 'Send the seller the first weekly update', 'live', 7],
  ['send', 'Send the signed contract to the lawyers, the lender and the title company', 'signed', 1], ['deposit', 'Make sure the buyer’s deposit arrived', 'signed', 3, 1], ['review', 'Attorney review ends, if the contract has one', 'signed', 'w5', 1], ['inspect', 'Inspection answers are due, if the contract asks for them', 'signed', 'w5', 1],
  ['title', 'Order the title work and the seller’s loan payoff', 'close', -25], ['value', 'The lender’s appraisal is done', 'close', -21, 1], ['loan', 'The buyer’s loan is approved', 'close', -14, 1], ['town', 'Ask the town about inspections or transfer stamps', 'close', -14, 1], ['moving', 'The seller books movers and ends the utilities', 'close', -10, 1], ['figures', 'The buyer has the lender’s final figures, due three business days before closing', 'close', -5], ['walk', 'Final walk-through', 'close', -1, 1], ['closing', 'Closing day', 'close', 0, 1], ['thanks', 'Ask the seller for a review', 'close', 3], ['later', 'Check in with the seller', 'close', 30],
];
export const newPlan = () => ({ live: '', signed: '', close: '', done: [], moved: {}, off: [], own: [] });

/** The plan once the seller accepts an offer: new contract dates, and the preparation left as it was. */
export function accepted(plan, offer, day = today()) { const before = new Set(STEPS.filter((s) => s[2] === 'live').map((s) => s[0])); return { ...plan, offer: offer.id, signed: day, close: good(offer.close) ? offer.close : plan.close, moved: Object.fromEntries(Object.entries(plan.moved).filter(([k]) => before.has(k))) }; }
/** Every step that has a date, in order: [{ key, say, due, done, seller, own }]. */
export function steps(h) {
  const p = h.plan ?? newPlan(), cash = h.offers.find((o) => o.id === p.offer)?.pay === 'Cash', skip = new Set([...p.off, ...(num(h.year) >= 1978 ? ['lead'] : []), ...(cash ? ['value', 'loan', 'figures'] : [])]);
  const due = ([key, , from, n]) => p.moved[key] || (typeof n === 'string' ? workdays(p[from], +n.slice(1)) : shift(p[from], n));
  return [...STEPS.filter(([k, , from]) => good(p[from]) && !skip.has(k)).map((s) => ({ key: s[0], say: s[1], due: due(s), done: p.done.includes(s[0]), seller: !!s[4], own: false })), ...p.own.map((o) => ({ key: o.id, say: o.say, due: o.due, done: p.done.includes(o.id), seller: false, own: true }))].map((s, i) => [s, i]).sort(([a, i], [b, j]) => a.due.localeCompare(b.due) || i - j).map(([s]) => s);
}
/** The open steps as late, this week and after, and the finished ones. */
export function sorted(h, day = today()) { const L = steps(h), open = L.filter((s) => !s.done), week = shift(day, 7); return { all: L, late: open.filter((s) => s.due < day), now: open.filter((s) => s.due >= day && s.due <= week), after: open.filter((s) => s.due > week), done: L.filter((s) => s.done) }; }
export const dueCount = (h, day = today()) => steps(h).filter((s) => !s.done && s.due <= day).length;

/** What the seller gets: the dates still ahead that concern them, in plain words. */
export function sellerDates(h, agent = {}, day = today()) { const L = steps(h).filter((s) => s.seller && !s.done && s.due >= day), f = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); return L.length ? [`What happens next${h.address ? ` with ${h.address}` : ''}:`, L.map((s) => `${f(s.due)}: ${s.say}`).join('\n'), `Dates can move. I’ll tell you if one does.${agent.name ? `\n${agent.name}` : ''}`].join('\n\n') : ''; }

/** All open dates as whole-day entries for a calendar. Opening it again replaces them. */
export function datesFile(h, now = new Date()) {
  const plain = (d) => d.replace(/-/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nino//Plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const s of steps(h).filter((x) => !x.done)) L.push('BEGIN:VEVENT', line('UID', `${h.id}-${s.key}@nino-plan`), `DTSTAMP:${stamp(now)}`, `SEQUENCE:${Math.floor(now / 1000) - 1735689600}`, `DTSTART;VALUE=DATE:${plain(s.due)}`, `DTEND;VALUE=DATE:${plain(shift(s.due, 1))}`, line('SUMMARY', mark(`${s.say}${h.address ? ` (${h.address})` : ''}`)), 'TRANSP:TRANSPARENT', 'END:VEVENT');
  return `${[...L, 'END:VCALENDAR'].join('\r\n')}\r\n`;
}
/** From storage or a saved copy: only what we know, with the right types. */
export function cleanPlan(o) {
  const p = newPlan(), text = (x, n) => (typeof x === 'string' ? x.slice(0, n) : ''), id = (x) => text(x, 40).replace(/[^\w-]/g, ''), ids = (a) => (Array.isArray(a) ? [...new Set(a.map(id).filter(Boolean))].slice(0, 300) : []); if (!o || typeof o !== 'object') return p;
  for (const k of ['live', 'signed', 'close']) if (good(o[k])) p[k] = o[k]; p.done = ids(o.done); p.off = ids(o.off); if (o.offer) p.offer = id(o.offer);
  for (const [k] of STEPS) if (good(o.moved?.[k])) p.moved[k] = o.moved[k]; p.own = (Array.isArray(o.own) ? o.own.slice(0, 200) : []).filter((x) => x && id(x.id) && text(x.say, 200) && good(x.due)).map((x) => ({ id: id(x.id), say: text(x.say, 200), due: x.due })); return p;
}
