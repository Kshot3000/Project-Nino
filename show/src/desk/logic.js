// The thinking behind the realtor workspace: no page, no storage, so tests/desk.test.mjs can check every answer.
import { cleanAround } from './around.js';
import { cleanStage } from './stage-math.js';
export const usd = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const lower = (s) => (/^[A-Z][a-z ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const pct = (v, d) => (v === '' || v == null ? d : num(v));

export const newHome = (o = {}) => ({ address: '', town: '', price: '', beds: '', baths: '', sqft: '', year: '', kind: 'House', status: 'For sale', features: '', open: '', link: '', owed: '', fee: '', costs: '', views: '', saves: '', showings: '', growth: '', tax: '', hoa: '', itemized: false, items: {}, tries: {}, around: { schools: [], trips: [] }, words: {}, photos: [], visitors: [], offers: [], comps: [], ...o });

/** "4 beds, 3 baths, 2,900 sq ft", leaving out what isn't known. */
export const facts = (h) => [num(h.beds) && count(num(h.beds), 'bed'), num(h.baths) && count(num(h.baths), 'bath'), num(h.sqft) && `${num(h.sqft).toLocaleString('en-US')} sq ft`].filter(Boolean).join(', ');

// ---- Words

const features = (h) => String(h.features ?? '').split(/[\n,;]+/).map((s) => s.trim().replace(/\.$/, '')).filter(Boolean);

/** Three drafts made only from what the agent typed, so nothing about the home is made up. */
export function drafts(h, agent = {}) {
  const f = features(h), kind = (h.kind || 'home').toLowerCase(), beds = num(h.beds), size = num(h.sqft), rooms = [...new Set(h.photos.filter((p) => p.name).map((p) => p.name))], where = h.address || 'this home', at = [h.address, h.town].filter(Boolean).join(', ');
  const first = `${beds ? `${beds === 8 || beds === 11 || beds === 18 ? 'An' : 'A'} ${beds}-bedroom ${kind}` : `A ${kind}`}${h.town ? ` in ${h.town}` : ''}${size ? ` with ${size.toLocaleString('en-US')} square feet` : ''}${num(h.baths) ? `${size ? ' and' : ' with'} ${count(num(h.baths), 'bath')}` : ''}.`;
  const notes = h.photos.filter((p) => p.note).map((p) => `${p.name ? `${p.name}: ` : ''}${p.name ? lower(p.note) : p.note}`.replace(/\.?$/, '.'));
  const tail = [h.link && `Look around: ${h.link}`, agent.name && `Ask ${agent.name}${agent.phone ? `, ${agent.phone}` : ''}`].filter(Boolean);
  return {
    listing: [first, f.length && `Features: ${list(f.map(lower))}.`, notes.join(' '), num(h.year) && `Built in ${num(h.year)}.`, h.open && `Open house ${h.open}.`].filter(Boolean).join(' '),
    text: [`Hi, it’s ${agent.name || 'your agent'}. ${where} is ${h.status === 'For sale' ? 'for sale' : h.status.toLowerCase()}${num(h.price) ? ` at ${usd(num(h.price))}` : ''}${facts(h) ? `: ${facts(h)}` : ''}.`, f[0] && `It has ${lower(f[0])}.`, h.link ? `You can look around here: ${h.link}` : 'Want to see it?'].filter(Boolean).join(' '),
    post: [`${h.status}: ${at || 'a new home'}`, [num(h.price) && usd(num(h.price)), facts(h)].filter(Boolean).join(' | '), f.slice(0, 4).map((x) => `• ${x}`).join('\n'), rooms.length > 2 && `Step from the ${lower(rooms[0])} to the ${lower(rooms[1])} on your phone.`, h.open && `Open house ${h.open}`, tail.join('\n'), agent.firm].filter(Boolean).join('\n\n'),
  };
}

/** What each text says now: the agent's own version, or the draft where they haven't changed it. */
export const texts = (h, agent) => { const d = drafts(h, agent); for (const k in d) if (h.words?.[k]) d[k] = h.words[k]; return d; };

// Fair housing: words that say who a home is for, or that an agent can't back up. "Family room", "walking distance" and "mother-in-law suite" are fine and must stay unflagged.
const RULES = [
  [/\b(?:perfect|ideal|great|good|made|best|suited) for (?:a |an |any |your |young |growing |new |large |small |active )*(?:famil(?:y|ies)|couples?|singles?|kids|children|retirees?|seniors?|empty[- ]nesters?|professionals?|students?|newlyweds)\b/gi, 'Says who should live here.', 'Describe the home instead, such as its bedrooms or fenced yard.'],
  [/\b(?:family[- ]friendly|family[- ]oriented|bachelor(?:ette)? pad|empty[- ]nesters?|mature (?:couple|person|adults?)|adults? only|no (?:kids|children)|child[- ]?free|kid[- ]friendly)\b/gi, 'Says who should live here.', 'Describe the home instead, such as its bedrooms or fenced yard.'],
  [/\b(?:christian|catholic|jewish|muslim|hindu|mormon|hispanic|latino|latina|black|white|african[- ]american|asian|chinese|indian|korean|polish|italian|irish|ethnic|integrated) (?:home|family|families|neighbou?rhood|area|community|section)\b/gi, 'Mentions religion, race or nationality.', 'Leave it out.'],
  [/\b(?:near|close to|steps from|by|next to) (?:\S+ ){0,3}?(?:church|synagogue|mosque|temple|parish)\b(?! (?:st|street|rd|road|ave|avenue|lane|ln|hill)\b)/gi, 'Uses a place of worship to describe the home.', 'Name a park, station or shop instead.'],
  [/\b(?:able[- ]bodied|no wheelchairs?|not suitable for (?:the )?(?:disabled|handicapped|elderly)|handicapped)\b/gi, 'Mentions disability.', 'State the feature, such as “step-free entry” or “three steps to the door”.'],
  [/\b(?:english[- ]speaking|(?:must )?speaks? english|(?:u\.?s\.?|american) citizens?(?: only)?|no immigrants)\b/gi, 'Mentions nationality or language.', 'Leave it out.'],
  [/\b(?:safe|low[- ]crime|crime[- ]free|exclusive|desirable) (?:\w+ )?(?:neighbou?rhood|area|street|community|block)\b/gi, 'A judgment about the area that you can’t back up.', 'Say a fact with a source, such as the distance to a park.'],
  [/\b(?:great|good|top|best|excellent|top[- ]rated) schools?\b/gi, 'A judgment about schools.', 'Name the school or district and let buyers look it up.'],
];
/** Words in a text to look at again: [{ said, why, instead }]. Helps; it is not legal advice. */
export const wordCheck = (text) => RULES.flatMap(([re, why, instead]) => [...String(text).matchAll(re)].map((m) => ({ at: m.index, said: m[0], why, instead }))).sort((a, b) => a.at - b.at).filter((x, i, all) => !i || x.at >= all[i - 1].at + all[i - 1].said.length).map(({ said, why, instead }) => ({ said, why, instead }));

// ---- Offers

const PARTS = [['title', 'Title insurance and closing'], ['lawyer', 'Lawyer'], ['stamps', 'Transfer tax'], ['months', 'Property tax credit'], ['repairs', 'Repairs and credits'], ['dues', 'Association fees'], ['other', 'Other costs']];
/** Closing costs at a price: one percentage, or the lines the realtor filled in. fee and costs are percentages of the price, stamps is dollars for each $1,000. */
const closing = (price, h) => (h.itemized ? PARTS.map(([k, name]) => { const v = num(h.items?.[k]); return [name, k === 'stamps' ? (price * v) / 1000 : k === 'months' ? (num(h.tax) / 12) * v : v]; }).filter(([, v]) => v) : [['Closing costs', (price * pct(h.costs, 2)) / 100]]);
/** Everything between a price and what the seller keeps: { lines: [[name, dollars]], net }. Offers, the net sheet and the presentation all come from here. */
export function sheet(price, h, credit = 0) { const lines = [['Agent fees', (price * pct(h.fee, 5)) / 100], ...closing(price, h), ...(credit ? [['Money back to the buyer', credit]] : []), ...(num(h.owed) ? [['Loan payoff', num(h.owed)]] : [])].map(([k, v]) => [k, Math.round(v)]); return { lines, net: price - lines.reduce((s, [, v]) => s + v, 0) }; }
/** What the seller keeps from one offer. */
export const net = (offer, h) => sheet(num(offer.price), h, num(offer.credit)).net;
/** The price that leaves the seller this much, rounded up to $500, or 0 if none does. Costs grow in a straight line with the price, so two points are enough. */
export function priceFor(goal, h) { const at0 = sheet(0, h).net, each = (sheet(1e6, h).net - at0) / 1e6; return goal && each > 0 ? Math.ceil((goal - at0) / each / 500 - 1e-6) * 500 : 0; }
/** Closing costs as one percentage, for the seller presentation. */
export const costsPct = (h, price) => (h.itemized && price ? String(+((100 * closing(price, h).reduce((s, [, v]) => s + v, 0)) / price).toFixed(2)) : h.costs);

/** Things that could still stop or shrink this sale, in plain words. */
export function risks(offer) {
  const r = [], p = num(offer.price), loan = offer.pay !== 'Cash';
  if (loan) r.push('The buyer’s loan has to be approved'); if (loan && !offer.approved) r.push('No approval letter from a lender yet');
  if (offer.inspect) r.push('Inspection could reopen the price'); if (offer.appraise && loan) r.push('The home has to appraise at the price'); if (offer.sell) r.push('The buyer must sell their own home first');
  if (p && num(offer.deposit) && num(offer.deposit) / p < 0.01) r.push('The deposit is under 1% of the price');
  return r;
}

/** Offers with what the seller keeps, most first, and what each one is best at. No single score: the seller decides. */
export function compare(h) {
  const L = h.offers.filter((o) => num(o.price)).map((o) => ({ ...o, net: net(o, h), risks: risks(o), best: [] })).sort((a, b) => b.net - a.net); if (L.length < 2) return L;
  const only = (pick, words, use = L) => { if (use.length < 2) return; const v = use.map(pick), lo = Math.min(...v); if (Math.max(...v) === lo) return; use.filter((o, i) => v[i] === lo).forEach((o) => o.best.push(words)); };
  only((o) => -o.net, 'Seller keeps the most'); only((o) => Date.parse(o.close), 'Closes first', L.filter((o) => /^\d{4}-\d\d-\d\d$/.test(o.close ?? ''))); only((o) => o.risks.length, 'Fewest things to go wrong');
  return L;
}

// ---- What the home should sell for

const monthNo = (s) => (/^\d{4}-\d\d$/.test(s ?? '') ? +s.slice(0, 4) * 12 + +s.slice(5, 7) : 0), cut = (list, p) => { const s = [...list].sort((a, b) => a - b), i = (s.length - 1) * p, f = Math.floor(i); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (i - f); };
export const FEWEST = 4;
/**
 * Each sale brought to this home's size and to today, then the range without the extremes. The same method as site/assets/value.js, which
 * tests/desk.test.mjs holds it to, except that the realtor can change the yearly price growth. now is a month such as "2027-01".
 */
export function price(h, now) {
  const grow = pct(h.growth, 6) / 100, size = num(h.sqft), to5 = (n) => Math.round(n / 5000) * 5000;
  const all = h.comps.map((c) => { const p = num(c.price), t = monthNo(c.sold), s = num(c.sqft); return { ...c, value: p && t ? p * (1 + (grow * Math.max(0, monthNo(now) - t)) / 12) * (size && s ? Math.sqrt(size / s) : 1) : 0 }; }), v = all.filter((c) => c.on && c.value).map((c) => c.value);
  if (v.length < FEWEST) return { all, used: v.length }; return { all, used: v.length, low: to5(cut(v, 0.15)), mid: to5(cut(v, 0.5)), high: to5(cut(v, 0.85)) };
}
/** How an asking price sits against the range, in one sentence. */
export function priceSay(r, ask) { if (!r.mid) return ''; if (!ask) return 'Add an asking price to see where it lands.'; if (ask > r.high) return `The asking price is ${usd(ask - r.high)} above what similar homes point to. Buyers may wait for it to drop.`; if (ask < r.low) return `The asking price is ${usd(r.low - ask)} below the range. That can draw several offers, or leave money behind.`; return 'The asking price is inside the range.'; }
/** County records are [address, place, year, size, beds, baths, style, x, z, [[month, price], ...]]. */
export const fromCounty = ({ o, sale, far }) => ({ id: `c-${o[0]}`.replace(/[^\w-]+/g, '-').slice(0, 40), address: o[0], price: String(sale[1]), sold: sale[0], sqft: String(o[3] || ''), beds: String(o[4] || ''), baths: String(o[5] || ''), far: Math.round(far * 3.281), county: true, on: true });
const plain = (s) => String(s).toLowerCase().replace(/[.,#]/g, ' ').replace(/\b(street|st|road|rd|avenue|ave|drive|dr|lane|ln|court|ct|place|pl|circle|cir|boulevard|blvd|terrace|ter|parkway|pkwy|way|north|south|east|west|n|s|e|w)\b/g, (w) => ({ street: 'st', road: 'rd', avenue: 'ave', drive: 'dr', lane: 'ln', court: 'ct', place: 'pl', circle: 'cir', boulevard: 'blvd', terrace: 'ter', parkway: 'pkwy', north: 'n', south: 's', east: 'e', west: 'w' })[w] ?? w).replace(/\s+/g, ' ').trim();
/** Homes in the records whose address starts with or holds what was typed. */
export function findHome(records, typed, max = 6) { const q = plain(typed); if (q.length < 3 || !/\d/.test(q)) return []; const bits = q.split(' '), hit = records.homes.filter((r) => { const a = plain(r[0]).split(' '); return a[0].startsWith(bits[0]) && (bits.length === 1 || a[0] === bits[0]) && bits.slice(1).every((b) => a.slice(1).some((w) => w.startsWith(b))); }); return hit.slice(0, max); }

// ---- Visitors and the seller

const FEEL = { love: 'loved it', maybe: 'might come back', no: 'said it isn’t for them' };
/** A message the agent can send as it is. Only for visitors who agreed to hear back. */
export function followUp(v, h, agent = {}) {
  const hi = `Hi ${String(v.name).trim().split(/\s+/)[0] || 'there'}, it’s ${agent.name || 'your host'} from the open house at ${h.address || 'the home'}.`, liked = v.liked?.length ? ` You liked the ${list(v.liked.map(lower))}.` : '', link = h.link ? ` You can walk through it again here: ${h.link}` : '';
  if (v.agent) return `${hi} Thank you for coming.${liked}${link} If anything comes up, your agent can reach me any time.`;
  return `${hi} Thank you for coming.${liked}${link} ${v.feel === 'love' ? 'Would you like to see it again this week, just you?' : v.feel === 'no' ? 'What would the right home have that this one didn’t?' : 'Is there anything you’d like to know before you decide?'}`;
}
/** Today's date where the realtor is, and the date some days later, as 2027-01-31. */
export const today = (add = 0, from = new Date()) => { const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** 'now', 'later' or '': whether this person should hear from the realtor. Someone who said no, or can't be reached, never comes up. */
export const waiting = (v, day = today()) => (!v.ok || !reach(v) ? '' : v.due ? (v.due <= day ? 'now' : 'later') : v.told ? '' : 'now');
/** Everyone waiting, across homes and people without one: [{ v, h, when }], the keenest and the longest waiting first. */
export function queue(homes, people = [], day = today()) {
  const all = [...homes.flatMap((h) => h.visitors.map((v) => ({ v, h }))), ...people.map((v) => ({ v, h: homes.find((h) => h.id && h.id === v.home) ?? null }))].map((x) => ({ ...x, when: waiting(x.v, day) })).filter((x) => x.when), keen = (v) => ({ love: 0, maybe: 1, no: 3 })[v.feel] ?? 2;
  return all.sort((a, b) => (a.when === b.when ? 0 : a.when === 'now' ? -1 : 1) || (a.when === 'later' ? a.v.due.localeCompare(b.v.due) : +!!a.v.agent - +!!b.v.agent || keen(a.v) - keen(b.v) || (a.v.due || a.v.at || '').localeCompare(b.v.due || b.v.at || '')));
}
/** The next message to someone: a thank-you first, then news about the home if there is any. */
export function nextMessage(v, h, agent = {}) {
  if (h && !v.told && !v.home) return followUp(v, h, agent); const hi = `Hi ${String(v.name).trim().split(/\s+/)[0] || 'there'}, it’s ${agent.name || 'your agent'}.`, at = h?.address || 'the home';
  if (!h) return `${hi} ${v.told ? 'I wanted to check in. Has anything changed in what you’re looking for?' : 'It was good to hear from you. When is a good time to talk about what you’re looking for?'}`;
  if (!v.told) return `${hi} It was good to hear from you about ${at}.${h.link ? ` You can walk through it here: ${h.link}` : ''} When would you like to see it?`;
  if (h.status === 'New price' && num(h.price)) return `${hi} The price of ${at} is now ${usd(num(h.price))}. Would you like to see it again?`;
  if (h.status === 'Under contract' || h.status === 'Sold') return `${hi} ${at.replace(/^./, (c) => c.toUpperCase())} is ${h.status.toLowerCase()} now. Shall I let you know when something like it comes up?`;
  return `${hi} I wanted to check in about ${at}. Are you still thinking about it, or has your search changed?`;
}
export const reach = (v) => { const c = String(v.contact ?? '').trim(); return /^\S+@\S+\.\S+$/.test(c) ? 'email' : c.replace(/\D/g, '').length >= 7 ? 'phone' : ''; };

/** The seller's update: figures and what people said, never names or contact details. */
export function update(h, shown = { count: 0, feels: [], comments: [] }) {
  const V = h.visitors, liked = {}; for (const v of V) for (const r of v.liked ?? []) liked[r] = (liked[r] ?? 0) + 1;
  const top = Object.entries(liked).sort((a, b) => b[1] - a[1]), feel = (k) => [...V.map((v) => v.feel), ...shown.feels].filter((f) => f === k).length;
  const figures = [[num(h.views), 'saw it online'], [num(h.saves), 'saved it'], [num(h.showings) + shown.count, 'private showings'], [V.length, 'came to the open house'], [h.offers.filter((o) => num(o.price)).length, 'offers']].filter(([n]) => n);
  const says = []; if (V.length) says.push(`${count(V.length, 'person', 'people')} came to the open house.`);
  const moods = ['love', 'maybe', 'no'].filter(feel).map((k) => `${feel(k)} ${FEEL[k]}`); if (moods.length) says.push(`${list(moods)}.`.replace(/^./, (c) => c.toUpperCase()));
  if (top.length) says.push(`What they liked most: ${list(top.slice(0, 3).map(([r, n]) => `the ${lower(r)} (${n})`))}.`);
  return { figures, says, liked: top, comments: [...V.map((v) => v.note?.trim()).filter(Boolean), ...shown.comments] };
}

/** What to do next for this home, most useful first: [{ tab, say }]. */
export function nextSteps(h, agent = {}) {
  const s = [], wait = h.visitors.filter((v) => waiting(v) === 'now').length, P = h.photos, joined = new Set(P.flatMap((p) => (p.doors.length ? [p.id, ...p.doors.map((d) => d.to)] : []))), alone = P.length > 1 ? P.filter((p) => !joined.has(p.id)).length : 0;
  if (wait) s.push({ tab: 'open', say: `Follow up with ${count(wait, 'visitor')}` });
  if (!h.address || !num(h.price)) s.push({ tab: 'home', say: 'Add the address and price' });
  if (!P.length) s.push({ tab: 'home', say: 'Add photos from your phone' }); else if (alone) s.push({ tab: 'home', say: `Join ${count(alone, 'photo')} to the walk-through` });
  if (!agent.name || !agent.firm) s.push({ tab: 'you', say: 'Add your name and brokerage' });
  const flagged = new Set(Object.values(texts(h, agent)).flatMap(wordCheck).map((x) => x.said.toLowerCase())).size; if (flagged) s.push({ tab: 'words', say: `Check ${count(flagged, 'phrase')} in your listing words` });
  return s;
}

/** A spreadsheet of visitors. A cell that a spreadsheet would run as a formula is made plain text. */
export const csv = (h) => [['Name', 'Phone or email', 'Has an agent', 'May follow up', 'How they felt', 'Liked', 'Comment', 'Came'], ...h.visitors.map((v) => [v.name, v.contact, v.agent ? 'Yes' : 'No', v.ok ? 'Yes' : 'No', FEEL[v.feel] ?? '', (v.liked ?? []).join('; '), v.note, v.at])].map((r) => r.map((c) => { let t = String(c ?? ''); if (/^[=+\-@\t\r]/.test(t) && !/^\+?[\d\s().-]+$/.test(t)) t = `'${t}`; return `"${t.replace(/"/g, '""')}"`; }).join(',')).join('\r\n');

/** Photos in the order a visitor would walk them, starting with the first; unjoined ones come last. */
export function route(photos) { const by = new Map(photos.map((p) => [p.id, p])), seen = new Set(), out = []; const go = (p) => { if (!p || seen.has(p.id)) return; seen.add(p.id); out.push(p.id); p.doors.forEach((d) => go(by.get(d.to))); }; photos.forEach(go); return out; }

/** The stored photos a home uses: the one shown, and the first version of one that was touched up. Another picture that can't be made again must be added here, or an account won't keep it. Furnished photos can: each device draws its own. */
export const needs = (h) => h.photos.flatMap((p) => [p.src ? '' : p.id, p.fix && !p.was ? `${p.id}-was` : '']).filter(Boolean);

const cleanPerson = (v) => { const text = (x, n) => (typeof x === 'string' ? x.slice(0, n) : ''); return { id: text(v.id, 40).replace(/[^\w-]/g, ''), at: text(v.at, 40), name: text(v.name, 80), contact: text(v.contact, 120), agent: !!v.agent, ok: !!v.ok, told: !!v.told, due: /^\d{4}-\d\d-\d\d$/.test(v.due ?? '') ? v.due : '', feel: FEEL[v.feel] ? v.feel : '', liked: (Array.isArray(v.liked) ? v.liked : []).slice(0, 20).map((x) => text(x, 60)).filter(Boolean), note: text(v.note, 2000), ...(v.home && { home: text(v.home, 40) }) }; };
export const cleanPeople = (a) => (Array.isArray(a) ? a.slice(0, 5000).filter((v) => v && typeof v === 'object').map(cleanPerson) : []);
/** A saved copy from another device, or from someone else's file: keep only what we know, with the right types. */
export function cleanHome(o) {
  if (!o || typeof o !== 'object') return null; const h = newHome(), text = (v, n = 2000) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : ''), arr = (v, n) => (Array.isArray(v) ? v.slice(0, n).filter((x) => x && typeof x === 'object') : []), id = (v) => text(v, 40).replace(/[^\w-]/g, '');
  for (const k in h) if (typeof h[k] === 'string') h[k] = text(o[k]) || h[k]; for (const k of ['listing', 'text', 'post']) if (o.words?.[k]) h.words[k] = text(o.words[k], 6000);
  h.photos = arr(o.photos, 60).map((p) => ({ id: id(p.id), name: text(p.name, 60), note: text(p.note, 300), ...(cleanStage(p.stage) && { stage: cleanStage(p.stage) }), w: num(p.w) || 3, h: num(p.h) || 2, doors: arr(p.doors, 12).map((d) => ({ x: Math.min(1, num(d.x)), y: Math.min(1, num(d.y)), to: id(d.to), say: text(d.say, 60) })) })).filter((p, i, all) => p.id && all.findIndex((q) => q.id === p.id) === i);
  if (o.sample === true) h.sample = true; h.around = cleanAround(o.around); h.itemized = o.itemized === true; for (const [k] of PARTS) { const t = text(o.items?.[k], 20); if (t) h.items[k] = t; } for (const k of ['a', 'b', 'c', 'goal']) { const t = text(o.tries?.[k], 20); if (t) h.tries[k] = t; }
  const ids = new Set(h.photos.map((p) => p.id)); h.photos.forEach((p) => (p.doors = p.doors.filter((d) => ids.has(d.to) && d.to !== p.id)));
  h.visitors = cleanPeople(o.visitors);
  h.comps = arr(o.comps, 40).map((c) => ({ id: id(c.id), address: text(c.address, 80), price: text(c.price, 20), sold: monthNo(c.sold) ? c.sold : '', sqft: text(c.sqft, 10), beds: text(c.beds, 5), baths: text(c.baths, 5), far: num(c.far), county: !!c.county, on: !!c.on }));
  h.offers = arr(o.offers, 100).map((x) => ({ id: id(x.id), from: text(x.from, 80), price: text(x.price, 20), credit: text(x.credit, 20), deposit: text(x.deposit, 20), close: text(x.close, 10), pay: x.pay === 'Cash' ? 'Cash' : 'Loan', approved: !!x.approved, inspect: !!x.inspect, appraise: !!x.appraise, sell: !!x.sell }));
  return h;
}
