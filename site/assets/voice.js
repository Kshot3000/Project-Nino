// The voice guide: a button visitors tap to talk to the site, or type. Drop it into any page:
//   <script>window.ninoGuide = { base: '../' }</script>   (optional, see DEFAULTS)
//   <script type="module" src="assets/voice.js"></script>
// It uses the browser's own speech features and the site's own data, so there is nothing to pay for and no server.
import { read } from './ask.js';

const HERE = new URL('../', import.meta.url).href;
const DEFAULTS = {
  base: HERE, data: `${HERE}data/guide.json`, records: `${HERE}data/records.json`, answers: `${HERE}data/guide-answers.json`, meaning: `${HERE}data/guide-meaning.json`, ai: new URL('ai/worker.js', import.meta.url).href, value: new URL('value.js', import.meta.url).href,
  frame: '#world', // the 3D explorer's frame, when the page has one
  color: '', accent: '', font: '', // default to the page's --sign and --sale colors and its own font
  // Addresses, from base. {id}: the home, {n}: its number, {hood}: its neighborhood, {q}: words, {where}: neighborhood or town
  pages: { home: 'homes/{id}.html', inside: 'living-neighborhood.html?home={n}#{hood}', find: 'living-neighborhood.html?find={q}#{hood}', place: 'living-neighborhood.html#{where}', search: 'search-homes.html?{q}', worth: 'home-value.html', report: 'home-value.html?address={q}', sell: 'sell.html', sold: 'recently-sold.html', market: 'market-intelligence.html', questions: 'resources-faq.html', saved: 'search-homes.html', contact: 'contact.html' },
  contact: null, // (about) => void, opens a contact form; without it the guide opens pages.contact
};
const G = window.ninoGuide ?? {}, S = { ...DEFAULTS, ...G, pages: { ...DEFAULTS.pages, ...G.pages } };
const link = (page, v = {}) => new URL(S.pages[page].replace(/\{(\w+)\}/g, (m, k) => (k === 'q' && page === 'search' ? v.q : encodeURIComponent(v[k] ?? ''))), new URL(S.base, location.href)).href;
const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : v != null && v !== false && e.setAttribute(k, v === true ? '' : v); e.append(...kids.flat().filter((x) => x != null)); return e; };
const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), month = (s) => new Date(+s.slice(0, 4), +s.slice(5) - 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`), far = (m) => (m < 320 ? `${Math.max(50, Math.round((m * 3.281) / 50) * 50)} feet` : `${(m / 1609.34).toFixed(1).replace('.0', '')} ${Math.abs(m / 1609.34 - 1) < 0.05 ? 'mile' : 'miles'}`);
const TRAIN = 1207, FILTERS = ['where', 'min', 'max', 'beds', 'baths', 'sqft', 'near', 'sort'];

// ---- What the guide remembers between pages, only in this tab
const KEY = 'nino-guide'; let mem = { open: false, log: [], list: [], at: 0, search: null, home: null, last: '', sound: null, met: false, then: null }; try { mem = { ...mem, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') }; } catch { /* storage can be off */ }
const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...mem, log: mem.log.slice(-6) })); } catch { /* remember for this page only */ } };
const once = (fn) => { let p; return () => (p ??= fn().catch((e) => { p = undefined; throw e; })); };
const json = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
const load = once(async () => { const d = await json(S.data); d.home = Object.fromEntries(d.homes.map((x) => [x.id, x])); d.places = [...d.hoods, ...d.towns].map((p) => [p.id, p.name]); d.town = Object.fromEntries(d.towns.map((t) => [t.id, t])); d.hood = Object.fromEntries(d.hoods.map((t) => [t.id, t])); return d; }), records = once(() => json(S.records)), answers = once(() => json(S.answers));

// ---- The 3D view, when this page has it
const frame = () => document.querySelector(S.frame); let bridge = false, turn = 0, here = '', inRoom = false; const waiting = new Map();
addEventListener('message', (e) => {
  const f = frame(), m = e.data; if (e.origin !== location.origin || !f || e.source !== f.contentWindow || !m) return;
  if (m.type === 'nino:did') { bridge = true; waiting.get(m.id)?.(m); }
  if (m.type === 'nino:did' || m.type === 'nino:at') { bridge = true; inRoom = !!m.room; const place = m.place; if (place) here = place; if (m.home?.index != null && place) mem.home = { id: `${place}-${m.home.index}` }; else if (m.home?.address) mem.home = { address: m.home.address }; else if (m.type === 'nino:at' && !m.home) mem.home = null; keep(); }
});
const drive = (cmd, wait = bridge ? 8000 : 15000) => new Promise((done) => { const f = frame(); if (!f?.contentWindow) { done(null); return; } const id = ++turn, t = setTimeout(() => { waiting.delete(id); done(null); }, wait); waiting.set(id, (m) => { clearTimeout(t); waiting.delete(id); done(m); }); f.contentWindow.postMessage({ type: 'nino:do', id, ...cmd }, location.origin); });

// ---- Answers. Each returns { say, homes?, acts?, go? }; go opens a page once the answer has been spoken
const words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean), AB = { n: 'north', s: 'south', e: 'east', w: 'west', st: 'street', dr: 'drive', ln: 'lane', ct: 'court', rd: 'road', ave: 'avenue', av: 'avenue', pl: 'place', cir: 'circle', blvd: 'boulevard', pkwy: 'parkway', ter: 'terrace' };
const brief = (x) => `${many(x.beds, 'bedroom')}, ${many(x.baths, 'bath')}, ${x.sqft.toLocaleString('en-US')} square feet`;
const matches = (d, f) => d.homes.filter((x) => (!f.where || x.hood === f.where || x.town === f.where) && x.price >= (f.min ?? 0) && x.price <= (f.max ?? Infinity) && x.beds >= (f.beds ?? 0) && x.baths >= (f.baths ?? 0) && x.sqft >= (f.sqft ?? 0) && (f.near !== 'train' || x.near.some(([k, , m]) => k === 'Metra station' && m < TRAIN))).sort((a, b) => { const s = f.sort ?? 'price', k = s.replace('-', ''); return (a[k] - b[k]) * (s[0] === '-' ? -1 : 1); });
const name = (d, id) => (d.hood[id] ?? d.town[id])?.name ?? '';
const spell = (d, f) => [f.beds && `${f.beds} or more bedrooms`, f.baths && `${f.baths} or more baths`, f.sqft && `at least ${f.sqft.toLocaleString('en-US')} square feet`, f.min && f.max ? `from ${money(f.min)} to ${money(f.max)}` : f.max ? `up to ${money(f.max)}` : f.min && `from ${money(f.min)}`, f.near && 'near a train'].filter(Boolean).join(', ') + (f.where ? ` in ${name(d, f.where)}` : '');
const query = (f) => { const q = new URLSearchParams(); for (const k of ['where', 'max', 'beds', 'near']) if (f[k]) q.set(k, f[k]); return q.toString(); };
const current = (d) => { const page = location.pathname.match(/homes\/([a-z-]+-\d+)\.html/)?.[1]; return d.home[mem.home?.id] ?? (mem.home ? null : d.home[page] ?? null); };
const monthly = (price, down = 20, rate = 6.5, tax = 2.3) => { const loan = price * (1 - down / 100), i = rate / 1200; return (i ? (loan * i) / (1 - (1 + i) ** -360) : loan / 360) + (price * tax) / 1200; };
const nearest = (x, kind) => x.near.filter(([k]) => k === kind).sort((a, b) => a[2] - b[2])[0];
const person = (d, about, label = `Ask ${d.agent.first}`) => [label, () => (S.contact ? S.contact(about) : window.nino?.openAsk ? window.nino.openAsk(about) : (location.href = link('contact')))], goTo = (label, page, v) => [label, link(page, v)];

async function address(text) {
  const d = await records(), w = words(text).map((x) => AB[x] ?? x), all = d.homes.filter((r) => { const t = r[0].toLowerCase().split(' '); return t[0] === w[0] && w.slice(1).every((x) => t.includes(x)); });
  return { d, all, hood: (r) => ({ id: d.hoods[r[1]][0], name: d.hoods[r[1]][1] }) };
}

const DO = {
  search: async (d, c) => {
    let f = Object.fromEntries(FILTERS.filter((k) => c[k]).map((k) => [k, c[k]])); const old = mem.search;
    if (c.more && old) { f = { ...old, ...f }; const x = d.home[mem.list[mem.at]]; if (c.shift === 'cheaper') f.max = Math.round(((x?.price ?? old.max ?? 5e5) - 1) / 1000) * 1000; if (c.shift === 'beds') f.beds = (old.beds ?? x?.beds ?? 2) + 1; if (c.shift === 'bigger') f.sqft = (x?.sqft ?? 1500) + 1; if (c.shift === 'smaller') f.sort = 'sqft'; }
    const found = matches(d, f), typed = c.type && c.type !== 'House' ? `The sample homes here are all houses, so I can’t show ${c.type.toLowerCase()}s. ` : ''; mem.search = f;
    if (!found.length) {
      // Say what would help: drop one wish at a time
      const ease = [['near', 'away from the train'], ['baths', 'with fewer baths'], ['sqft', 'in other sizes'], ['where', 'in other neighborhoods'], ['beds', 'with fewer bedrooms'], ['max', 'at a higher price']].filter(([k]) => f[k]).map(([k, t]) => [matches(d, { ...f, [k]: undefined }).length, t, k]).filter(([n]) => n).sort((a, b) => b[0] - a[0])[0];
      return { say: `${typed}Nothing matches${spell(d, f) ? ` ${spell(d, f)}` : ''}. ${ease ? `There ${ease[0] === 1 ? 'is' : 'are'} ${ease[0]} ${ease[1]}.` : ''}`, acts: ease ? [['Show those', () => ask({ do: 'search', ...f, [ease[2]]: undefined, text: '' }, `Show homes ${ease[1]}`)]] : [person(d, `Homes ${spell(d, f)}`)] };
    }
    mem.list = found.map((x) => x.id); mem.at = 0; mem.home = { id: found[0].id }; let x = found[0]; const lead = f.sort === '-price' ? 'The highest priced' : f.sort === '-sqft' ? 'The largest' : f.sort === 'sqft' ? 'The smallest' : 'The lowest priced', flown = frame() ? await drive({ do: 'search', ...f }) : null, first = flown?.ok && flown.home?.index != null && d.home[`${flown.place}-${flown.home.index}`]; if (first && found.length > 1 && first !== x && first.price === x.price) x = first;
    return { say: `${typed}I found ${many(found.length, 'sample home')}${spell(d, f) ? ` ${/^(in|near) /.test(spell(d, f).trim()) ? '' : 'with '}${spell(d, f).trim()}` : ''}. ${found.length > 1 ? `${lead} is` : 'It’s'} ${money(x.price)} on ${x.street}, with ${brief(x)}.${mem.met ? '' : ' These listings are invented for this preview, so none is really for sale.'}`.replace('with from', 'from').replace('with up to', 'priced up to').replace('with at least', 'with at least'), homes: flown?.ok ? [x] : found.slice(0, 8), acts: [goTo(found.length > 1 ? `See all ${found.length}` : 'See it on the list', 'search', { q: query(f) })] };
  },
  next: (d) => step(d, 1), back: (d) => step(d, -1),
  about: async (d, c) => {
    const x = current(d); if (!x && mem.home?.address) return DO.sold(d, { address: mem.home.address, text: '' }); if (!x) return { say: 'Which home do you mean? Open one, or ask me for something like homes under $400,000.' }; mem.home = { id: x.id };
    const train = nearest(x, 'Metra station'), park = nearest(x, 'Park');
    if (c.ask === 'price') return { say: `The sample home on ${x.street} is priced at ${money(x.price)}. With 20% down at an example rate of 6.5%, that’s about ${money(monthly(x.price))} a month with property tax.`, homes: [x] };
    if (c.ask === 'near') return { say: `${train ? `${train[1]} station is about ${far(train[2])} away` : 'I don’t have a station near it'}${park ? `, and ${park[1]} is about ${far(park[2])} away` : ''}. That’s in a straight line, so the walk is a little longer.`, homes: [x] };
    if (c.ask === 'year') return { say: x.year ? `County records say the house was built in ${x.year}.` : 'The county has no year for this one.', homes: [x] };
    return { say: `It’s a sample listing on ${x.street} in ${d.hood[x.hood].name}: ${money(x.price)}, ${brief(x)}${x.year ? `, built in ${x.year}` : ''}. ${x.text}`, homes: [x] };
  },
  inside: (d) => enter(d, { do: 'inside' }), room: (d, c) => enter(d, { do: 'room', room: c.room }),
  outside: async (d) => { const r = await drive({ do: 'outside' }); if (r?.ok) return { say: 'Back outside.' }; const x = current(d); return x ? { say: 'Here it is from the street.', go: link('home', x) } : { say: 'You’re already outside.' }; },
  walk: async (d) => { const r = await drive({ do: 'walk' }); if (r?.ok) return { say: 'Let’s walk. Tap anywhere to take over.' }; const x = current(d); return { say: 'Let’s go for a walk in 3D.', go: x ? link('inside', { n: x.i, hood: x.hood }) : link('place', { where: 'winston-park' }), then: { do: 'walk' } }; },
  stop: async () => { hush(); void drive({ do: 'stop' }, 300); return { say: '', quiet: true }; },
  place: async (d, c) => {
    const p = d.hood[c.where] ?? d.town[c.where], n = matches(d, { where: c.where }).length, about = d.hood[c.where] ? `${p.about}${p.median ? ` In the last year, the middle sale price was ${money(p.median)}, from ${many(p.sold, 'recorded sale')}.` : ''}` : `In ${p.name}, the middle price was ${money(p.median)} across ${p.sales} recorded sales in 180 days.`;
    if (c.tell) return { say: about, acts: [goTo(`See ${p.name} in 3D`, 'place', { where: c.where }), [`${many(n, 'home')} for sale`, () => ask({ do: 'search', where: c.where, text: '' }, `Homes in ${p.name}`)]] };
    const r = await drive({ do: 'place', where: c.where }); if (r?.ok) return { say: `Here’s ${p.name}. ${about}` }; return { say: `Taking you to ${p.name}.`, go: link('place', { where: c.where }) };
  },
  find: async (d, c) => { const r = await lookup(d, c); if (!r.rec) return r; if (frame() && here !== r.hood.id) await drive({ do: 'place', where: r.hood.id }); const flown = await drive({ do: 'find', address: r.rec[0] }); mem.home = { address: r.rec[0] }; return flown?.ok ? { say: `Here’s ${r.rec[0]}. ${history(r.rec)}` } : { say: `Flying to ${r.rec[0]}. ${history(r.rec)}`, go: link('find', { q: r.rec[0], hood: r.hood.id }) }; },
  facts: async (d, c) => { const r = await lookup(d, c); if (!r.rec) return r; const [street, , year, sf, beds, baths] = r.rec, bits = [year && `built in ${year}`, sf && `${sf.toLocaleString('en-US')} square feet`, beds && many(beds, 'bedroom'), baths && many(baths, 'bath')].filter(Boolean); mem.home = { address: street }; return { say: `County records list ${street} in ${r.hood.name}${bits.length ? ` as ${list(bits)}` : ' without a size'}. ${history(r.rec)}`, acts: [goTo('See it in 3D', 'find', { q: street, hood: r.hood.id }), goTo('Nearby sales', 'report', { q: street })] }; },
  sold: async (d, c) => {
    const r = await lookup(d, c); if (!r.rec) return r; mem.home = { address: r.rec[0] }; let guess = '';
    if (/worth|value/.test(c.text)) { try { await import(S.value); const V = globalThis.homeValue, t = new Date(), now = t.getFullYear() * 12 + t.getMonth() + 1, all = V.similar(r.rec, r.data.homes, now).slice(0, 8), v = V.range(r.rec, all, now); if (v) guess = ` Going by ${all.length} similar homes that sold nearby, a rough estimate today is ${money(v.low)} to ${money(v.high)}. That isn’t an appraisal, because records can’t see the condition.`; } catch { /* the sale history still answers */ } }
    return { say: history(r.rec, true) + guess, acts: [goTo('Nearby sales', 'report', { q: r.rec[0] }), goTo('See it in 3D', 'find', { q: r.rec[0], hood: r.hood.id })] };
  },
  market: (d, c) => {
    const t = d.town[c.where], p = d.hood[c.where]; if (p && !(t && d.towns.some((x) => x.id === c.where))) return { say: p.median ? `In ${p.name}, the middle sale price over the last year was ${money(p.median)}, from ${many(p.sold, 'recorded sale')}.` : `There are too few recent sales in ${p.name} for a fair figure.`, acts: [goTo('Recent sales', 'sold'), person(d, `Prices in ${p.name}`)] };
    if (t) return { say: `The middle sale price in ${t.name} was ${money(t.median)}, from ${t.sales} recorded sales in the 180 days to ${d.asOf}.`, acts: [goTo('Market figures', 'market')] };
    return { say: `In the 180 days to ${d.asOf}, the middle sale price was ${list([...d.towns].sort((a, b) => a.median - b.median).map((x) => `${money(x.median)} in ${x.name}`))}. These are recorded sales from Cook County.`, acts: [goTo('Market figures', 'market')] };
  },
  recent: (d, c) => { const all = d.hoods.filter((x) => !c.where || x.id === c.where || x.town === c.where).flatMap((x) => x.latest.map((s) => [...s, x])).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 3); return all.length ? { say: `The latest recorded sales${c.where ? ` in ${name(d, c.where)}` : ''}: ${list(all.map(([a, t, p]) => `${a} for ${money(p)} in ${month(t)}`))}.`, acts: [goTo('More sales', 'sold')] } : { say: 'I don’t have a recent sale there.' }; },
  payment: (d, c) => { const x = current(d), price = c.price ?? x?.price; if (!price) return { say: 'For what price? You could say, the payment on $400,000 with 10% down.' }; const down = c.down ?? 20, rate = c.rate ?? 6.5; return { say: `On ${money(price)} with ${down}% down at ${rate}%${c.rate ? '' : ', an example rate'}, it comes to about ${money(monthly(price, down, rate))} a month over 30 years. That includes property tax at 2.3% a year, and leaves out insurance and association fees.`, acts: [person(d, `Payment on ${money(price)}`)] }; },
  worth: (d) => ({ say: 'Tell me the address, like: what is 1343 East Dorothy Drive worth? I can look at sales of similar homes nearby.', acts: [goTo('Look up my home', 'worth'), person(d, 'What my home is worth')] }),
  sell: (d) => ({ say: `I can show what homes near yours sold for if you tell me your address. ${d.agent.first} can walk through it with you and set a price.`, acts: [goTo('How selling works', 'sell'), person(d, 'Selling my home')] }),
  contact: (d, c) => ({ say: `You can call ${d.agent.first} at ${d.agent.phone}, or I can open a message for you to send.`, acts: [[`Call ${d.agent.phone}`, `tel:${d.agent.phone.replace(/\D/g, '')}`], person(d, current(d) ? `The sample home on ${current(d).street}` : '', 'Write a message')] }),
  save: (d) => { const x = current(d); if (!x) return { say: 'Which home? Open one or search first, then say save this one.' }; try { const a = new Set(JSON.parse(localStorage.getItem('saved-homes') ?? '[]')); a.add(x.id); localStorage.setItem('saved-homes', JSON.stringify([...a])); } catch { return { say: 'This browser won’t let me save homes.' }; } document.querySelectorAll(`[data-save="${x.id}"]`).forEach((b) => b.setAttribute('aria-pressed', 'true')); return { say: `Saved the home on ${x.street}. It stays in this browser.` }; },
  saved: (d) => { let a = []; try { a = JSON.parse(localStorage.getItem('saved-homes') ?? '[]'); } catch { /* none */ } const homes = a.map((id) => d.home[id]).filter(Boolean); if (!homes.length) return { say: 'You haven’t saved any homes yet. Say save this one when you like a home.' }; mem.list = homes.map((x) => x.id); mem.at = 0; return { say: `You’ve saved ${many(homes.length, 'home')}.`, homes }; },
  reset: () => { mem.list = []; mem.search = mem.home = null; return { say: 'Starting fresh. What are you looking for?' }; },
  repeat: () => ({ say: mem.last || 'I haven’t said anything yet.' }),
  who: (d) => ({ say: `I’m an automated guide for this site, not ${d.agent.first} and not a person. I answer from the site’s homes and Cook County records. ${d.agent.first} answers calls at ${d.agent.phone}.`, acts: [person(d, '')] }),
  help: () => ({ say: 'Ask me for homes by price, bedrooms or neighborhood, what a house sold for, or what homes cost in a town. You can also say next, take me inside, or call Michael.'.replace('Michael', () => name.first ?? 'the agent'), tips: true }),
  hello: () => ({ say: 'Hello. What kind of home are you looking for?', tips: true }), thanks: () => ({ say: 'You’re welcome.' }),
  fairhousing: (d) => ({ say: 'I can’t describe who lives in an area or call one safe. Fair housing rules apply to me too. Local police departments publish crime figures you can check yourself. I can tell you about prices, homes, parks and trains.' }),
  schools: (d, c) => { const x = current(d), town = d.town[c.where] ?? d.town[d.hood[c.where]?.town ?? x?.town], s = x && !c.where && nearest(x, 'School'); return { say: `I don’t rate schools. ${s ? `The closest one on the map is ${s[1]}, about ${far(s[2])} away. ` : ''}${town?.schools ?? 'Most of Palatine is in high school District 211, and the other three towns here are in District 214.'} Confirm any address with the district.` }; },
  answer: async (d, c) => passage(d, (await answers())[c.n], c.text),
  unknown: async (d, c) => {
    const x = best(await answers().catch(() => []), c.text); if (x) return passage(d, x, c.text);
    return { say: `I don’t have an answer for that. ${d.agent.first} would, and I can open a message with your question in it.`, acts: [person(d, c.text ? `Question: ${c.text}` : ''), ...(d.ai && c.text && !on.meaning && globalThis.Worker && globalThis.WebAssembly ? [['Understand me better (28 MB)', () => turnOn('meaning', c.text)]] : [])], tips: !mem.met };
  },
};
const passage = (d, x, text) => ({ say: x[1], title: x[0], acts: [[/articles/.test(x[2]) ? 'Read the article' : 'Read more', new URL(x[2], new URL(S.base, location.href)).href], person(d, `Question: ${text}`)] });
const STOP = new Set('the and for are you can what how does this that with about from have has why when where which who will would should could there their they tell know want need mean means much many any out get not but was were his her its our your one please home homes house houses'.split(' ')), stem = (x) => x.replace(/ies$/, 'y').replace(/(tion|ing|ed|es|s|e)$/, '');
/** The site's own answer that covers most of the question, counting unusual words for more. Null when none covers enough. */
function best(all, text) {
  const w = [...new Set(words(text.replace(/\bhoa\b/gi, 'association')))].filter((x) => x.length > 2 && !STOP.has(x)).map(stem); if (!w.length || !all.length) return null; all.index ??= all.map(([q, a]) => [new Set(words(q).map(stem)), new Set(words(a).map(stem))]);
  if (!all.seen) { all.seen = {}; for (const [q, a] of all.index) for (const t of new Set([...q, ...a])) all.seen[t] = (all.seen[t] ?? 0) + 1; }
  const rare = (x) => Math.log(1 + all.length / (all.seen[x] ?? 0.5)), total = w.reduce((n, x) => n + rare(x), 0); let top = 0, pick = null;
  all.index.forEach(([q, a], i) => { let got = 0, inQ = 0, hit = 0; for (const x of w) { if (q.has(x)) { got += rare(x); inQ++; hit++; } else if (a.has(x)) { got += rare(x) * 0.55; hit++; } } const score = inQ && (hit > 1 || all.seen[w[0]] < 5) ? got / total + (/\?$/.test(all[i][0]) ? 0.06 : 0) - q.size * 0.004 : 0; if (score > top) { top = score; pick = all[i]; } }); return top > 0.62 ? pick : null;
}

const history = (r, first = false) => (r[9].length ? `${first ? `${r[0]} last sold` : 'It last sold'} for ${money(r[9][0][1])} in ${month(r[9][0][0])}${r[9][1] ? `, and before that for ${money(r[9][1][1])} in ${month(r[9][1][0])}` : ''}.` : `The county shows no recorded sale for ${first ? r[0] : 'it'}.`);
async function lookup(d, c) {
  const { d: data, all, hood } = await address(c.address); if (all.length === 1) return { rec: all[0], hood: hood(all[0]), data };
  if (all.length > 1 && all.length < 7) return { say: `I have ${all.length} homes like that. Which one?`, acts: all.map((r) => [`${r[0]}, ${hood(r).name}`, () => ask({ ...c, address: r[0] }, r[0])]) };
  return { say: `I couldn’t find ${c.address.replace(/\b[a-z]/g, (x) => x.toUpperCase())}. I know ${data.homes.length.toLocaleString('en-US')} addresses in ${data.hoods.length} neighborhoods so far.`, acts: [goTo('Search addresses', 'worth'), person(d, `The home at ${c.address}`)] };
}
async function step(d, by) {
  if (!mem.list.length) mem.list = matches(d, {}).map((x) => x.id), mem.at = by > 0 ? -1 : 0; const to = mem.at + by; if (to < 0) return { say: 'That’s the first one.' }; if (to >= mem.list.length) return { say: 'That was the last one. You can ask for a different price or neighborhood.' };
  mem.at = to; const x = d.home[mem.list[to]]; mem.home = { id: x.id }; if (frame()) await drive({ do: by > 0 ? 'next' : 'back' }); return { say: `${to + 1} of ${mem.list.length}: ${money(x.price)} on ${x.street}, with ${brief(x)}.`, homes: [x] };
}
async function enter(d, cmd) {
  // No home is open yet: open the one meant, by searching for exactly that one, then go in
  // Going to another room walks there, up the stairs if need be, so give a home that is already open time to answer
  if (inRoom && cmd.room) status(`Walking to the ${{ living: 'living room', dining: 'dining room' }[cmd.room] ?? cmd.room}`);
  let r = await drive(cmd, bridge && mem.home ? 45000 : undefined); if (inRoom) status('');
  if (r && !r.ok && !r.home) {
    const n = location.search.match(/[?&]home=(\d+)/)?.[1], x = d.home[`${here}-${n}`] ?? current(d) ?? d.home[mem.list[mem.at]] ?? matches(d, { where: here })[0];
    if (x && (await drive({ do: 'search', where: x.hood, min: x.price, max: x.price, beds: x.beds }, 25000))?.ok) r = await drive(cmd, 25000);
  }
  const what = cmd.room ? `the ${{ living: 'living room', dining: 'dining room', entry: 'entry' }[cmd.room] ?? cmd.room}` : 'inside'; if (r?.ok) return { say: cmd.room ? `Here’s ${what}.` : 'Come on in. These rooms are an example, not the inside of the real house.' };
  if (!r && cmd.room && inRoom) return { say: `We’re on our way to ${what}.` }; // still walking on a slow device: never reload the page under the visitor
  if (r?.home && cmd.room) return { say: `I can’t show ${what} here. You can see the entry, living room, kitchen, dining room, bedroom and bathroom.` };
  const x = current(d) ?? d.home[mem.list[0]] ?? matches(d, { where: here })[0] ?? d.homes[0]; mem.home = { id: x.id }; return { say: `Opening the sample home on ${x.street}. ${cmd.room ? `Then we’ll go to ${what}.` : 'We’ll go straight in.'}`, go: link('inside', { n: x.i, hood: x.hood }), then: cmd };
}

// ---- Two optional AI models that run in the visitor's own browser, each fetched only when they ask for it
const want = { get: (k) => { try { return localStorage.getItem(`nino-guide-${k}`) === '1'; } catch { return false; } }, set: (k, v) => { try { v ? localStorage.setItem(`nino-guide-${k}`, '1') : localStorage.removeItem(`nino-guide-${k}`); } catch { /* for this visit only */ } } }, on = { meaning: false, listen: false };
let worker, jobs = 0; const doing = new Map();
const ai = (job, input, progress) => new Promise((done, fail) => {
  if (!worker) { // a worker file must come from the page's own site, so another site's page gets it through a small wrapper
    worker = new URL(S.ai).origin === location.origin ? new Worker(S.ai, { type: 'module' }) : new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(S.ai)}`], { type: 'text/javascript' })), { type: 'module' });
    worker.onmessage = ({ data: m }) => { if (m.of) { doing.forEach((d) => d.job === m.job && d.progress?.(m.done, m.of)); return; } const d = doing.get(m.id); doing.delete(m.id); m.error ? d?.fail(new Error(m.error)) : d?.done(m.result); }; worker.onerror = (e) => { doing.forEach((d) => d.fail(new Error(e.message ?? 'worker'))); doing.clear(); worker = null; };
  }
  const id = ++jobs; doing.set(id, { job, done, fail, progress }); worker.postMessage({ id, job, input });
});
const vectors = once(async () => { const m = await json(S.meaning), b = atob(m.vectors), v = new Int8Array(b.length); for (let i = 0; i < b.length; i++) v[i] = b.charCodeAt(i); return { commands: m.commands, v, n: v.length / m.commands.length }; });
/** The command whose example is closest in meaning, or null when nothing is close. */
async function meaning(text) { const [m, q] = await Promise.all([vectors(), ai('meaning', text)]); let top = 0.33, pick = null; for (let i = 0; i < m.commands.length; i++) { let d = 0; for (let j = 0; j < m.n; j++) d += m.v[i * m.n + j] * q[j]; d /= 256; if (d > top) { top = d; pick = m.commands[i]; } } return pick && { cmd: pick, sure: top > 0.5 }; }
async function turnOn(job, again) {
  const p = h('p', { class: 'it' }, 'Getting ready'); log.append(p); log.scrollTop = log.scrollHeight;
  try { await Promise.all([ai(job, null, (a, b) => { p.textContent = `Downloading, ${Math.round((a / b) * 100)}%`; }), job === 'meaning' ? vectors() : null]); on[job] = true; want.set(job, true); p.textContent = job === 'meaning' ? 'Ready. You can put things your own way now.' : 'Ready. Your voice stays on this device now.'; notice(); paint(); if (again) void ask(again); } catch (e) { console.error(e); p.textContent = 'That didn’t download. The guide still works without it.'; }
}
const wake = once(async () => { const d = await load(); if (!d.ai) return; for (const job of ['meaning', 'listen']) if (want.get(job)) ai(job).then(() => { on[job] = true; notice(); paint(); }).catch(() => {}); });

// ---- Speaking. Long answers go out sentence by sentence, because some browsers stop after 15 seconds
const synth = window.speechSynthesis; let speaking = 0;
const voice = () => { const all = (synth?.getVoices() ?? []).filter((v) => /^en[-_]US/i.test(v.lang)), good = [/Natural/i, /Premium|Enhanced/i, /Google US/i, /Ava|Samantha|Allison|Zoe/i]; for (const g of good) { const v = all.find((x) => g.test(x.name)); if (v) return v; } return all.find((v) => v.default) ?? all[0]; };
const hush = () => { speaking++; synth?.cancel(); paint(); };
const speak = (text) => new Promise((done) => {
  if (!synth || !text) { done(); return; } const mine = ++speaking, v = voice(), bits = text.replace(/(\d)%/g, '$1 percent').match(/[^.!?]+(?:[.!?](?=\d)[^.!?]*)*[.!?]*/g) ?? [text]; synth.cancel(); let left = bits.length; const end = () => { if (mine === speaking) speaking = 0; clearTimeout(cap); paint(); done(); }, cap = setTimeout(end, 4000 + text.length * 95);
  bits.forEach((t) => { const u = new SpeechSynthesisUtterance(t.trim()); u.lang = 'en-US'; if (v) u.voice = v; u.rate = 1.04; u.onend = u.onerror = () => { if (--left === 0 || mine !== speaking) end(); }; synth.speak(u); }); paint();
});

// ---- Listening. Only ever after a tap
const Rec = window.SpeechRecognition ?? window.webkitSpeechRecognition; let rec = null, local = false, heard = '';
// Asked only in Chrome itself and only once the guide is open: other Chromium builds can crash the page on this question
const askLocal = once(async () => { if (!Rec?.available || !navigator.userAgentData?.brands.some((b) => b.brand === 'Google Chrome')) return; local = (await Rec.available({ langs: ['en-US'], processLocally: true })) === 'available'; if (local) notice(); });
/** Records until the visitor stops talking, then turns it into text with the model on this device. */
async function listenHere() {
  if (rec) { rec.stop(); return; } hush(); if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }
  let mic; rec = { stop() {}, abort() {} }; paint(); try { mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } }); } catch { rec = null; paint(); status('The microphone is off for this site. Turn it on in your browser’s settings, or type your question.'); return; }
  const tape = new MediaRecorder(mic), bits = [], cx = new AudioContext(), ear = cx.createAnalyser(), buf = new Float32Array(1024), began = Date.now(); let spoke = 0, quiet = Date.now(), drop = false, floor = 0.01; ear.fftSize = 1024; cx.createMediaStreamSource(mic).connect(ear); void cx.resume();
  const end = () => { if (tape.state !== 'inactive') tape.stop(); }, tick = setInterval(() => { ear.getFloatTimeDomainData(buf); const v = Math.sqrt(buf.reduce((n, x) => n + x * x, 0) / buf.length), t = Date.now(); if (t - began < 300) floor = Math.max(0.006, Math.min(0.03, v * 1.6)); else if (v > floor * 1.8) { spoke ||= t; quiet = t; } if ((spoke && t - quiet > 1100) || t - began > 12000 || (!spoke && t - began > 6000)) end(); }, 60);
  rec = { stop: end, abort: () => { drop = true; end(); } }; status('Listening'); paint(); tape.ondataavailable = (e) => bits.push(e.data);
  tape.onstop = async () => {
    clearInterval(tick); mic.getTracks().forEach((t) => t.stop()); rec = null; paint(); if (drop) { void cx.close(); status(''); return; } if (!spoke && Date.now() - began > 5900) { void cx.close(); status('I didn’t hear anything. Tap the microphone and try again.'); return; } status('One moment');
    try { const a = await cx.decodeAudioData(await new Blob(bits, { type: tape.mimeType }).arrayBuffer()), off = new OfflineAudioContext(1, Math.ceil(a.duration * 16000), 16000), src = off.createBufferSource(); src.buffer = a; src.connect(off.destination); src.start(); const text = (await ai('listen', (await off.startRendering()).getChannelData(0))).replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim(); if (text) void ask(text, text, true); else status('I didn’t catch that. Tap the microphone and try again.'); } catch (e) { console.error(e); status('That didn’t work. You can type your question.'); } finally { void cx.close(); }
  }; tape.start();
}
function listen() {
  if (on.listen) { void listenHere(); return; } if (!Rec) { void turnOn('listen'); return; }
  if (rec) { rec.stop(); return; } hush(); if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); /* phones only let a page speak after it has spoken during a tap */ }
  heard = ''; let failed = ''; const r = new Rec(); rec = r; r.lang = 'en-US'; r.interimResults = true; r.maxAlternatives = 1; r.continuous = false; if (local) r.processLocally = true;
  r.onresult = (e) => { heard = [...e.results].map((x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim(); live.textContent = heard; };
  r.onerror = (e) => { failed = e.error; }; r.onend = () => {
    if (rec !== r) return; rec = null; paint(); if (heard) { const t = heard; live.textContent = ''; void ask(t, t, true); return; }
    const why = { 'not-allowed': 'The microphone is off for this site. Turn it on in your browser’s settings, or type your question.', 'service-not-allowed': 'This browser doesn’t allow speech here. You can type your question.', 'audio-capture': 'I can’t find a microphone. You can type your question.', network: 'The browser couldn’t reach its speech service. You can type your question.', 'language-not-supported': 'This browser can’t listen in English. You can type your question.' }[failed]; if (failed !== 'aborted') status(why ?? 'I didn’t hear anything. Tap the microphone and try again.'); if (why) box.focus();
  };
  try { r.start(); status(''); live.textContent = 'Listening'; paint(); } catch { rec = null; status('The microphone didn’t start. You can type your question.'); }
}

// ---- The panel
const CSS = `:host{all:initial;--c:var(--guide-color,var(--sign,#0b6b4f));--a:var(--guide-accent,var(--sale,#c93820));position:fixed;z-index:40;right:max(20px,env(safe-area-inset-right));bottom:calc(20px + var(--guide-lift,0px) + env(safe-area-inset-bottom));color:#14221c;font:400 17px/1.45 var(--guide-font,inherit)}
*{box-sizing:border-box;min-width:0;font-family:inherit}[hidden]{display:none!important}button,a{cursor:pointer;-webkit-tap-highlight-color:transparent}:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}
.start svg{margin-right:4px}.start{display:flex;align-items:center;gap:6px;height:58px;padding:2px 24px 0 18px;border:0;border-radius:29px;background:var(--c);color:#fff;font-size:17px;font-weight:700;box-shadow:0 0 0 3px #fff,0 8px 28px #0005}.start:hover{filter:brightness(1.1)}svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.panel{display:flex;flex-direction:column;width:392px;max-height:min(640px,calc(100dvh - 40px - var(--guide-lift,0px)));background:#fff;border-radius:20px;box-shadow:0 0 0 1px #0001,0 18px 60px #0006;overflow:hidden}
header{display:flex;align-items:center;gap:4px;padding:10px 10px 8px 18px;background:var(--c);color:#fff}header b{flex:1;font-size:18px;line-height:1.2;padding-top:3px}header small{display:block;font-size:14px;font-weight:400;opacity:.9}header button{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:50%;background:none;color:#fff}header button:hover{background:#fff2}
.log{flex:1 1 auto;overflow-y:auto;padding:16px 18px;display:flex;flex-direction:column;gap:12px;overscroll-behavior:contain}.log>*{flex:none}.log p{margin:0}.me{align-self:flex-end;max-width:85%;padding:9px 15px 6px;border-radius:18px 18px 4px 18px;background:#e4ece4;font-weight:600}.it{max-width:100%}.it b{display:block}
.row{display:flex;flex-wrap:wrap;gap:8px}.row button,.row a{display:inline-flex;align-items:center;min-height:44px;padding:5px 15px 2px;border:0;border-radius:10px;background:#e4ece4;color:#14221c;font-size:16px;font-weight:700;line-height:1.2;text-align:left;text-decoration:none}.row button:hover,.row a:hover{background:#d3ded3}
.homes{display:flex;gap:10px;overflow-x:auto;margin:0 -18px;padding:2px 18px 6px;scroll-snap-type:x proximity;scroll-padding:18px}.homes a{flex:0 0 208px;scroll-snap-align:start;color:inherit;text-decoration:none;font-size:15px;line-height:1.35}.homes a:only-child{flex-basis:100%}.homes img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:12px;background:#dbe8d6;margin-bottom:7px}.homes b{display:block;font-size:19px}
.foot{padding:12px 14px 12px;border-top:1px solid #d5ddd5;display:grid;gap:8px}.live{margin:0;min-height:24px;font-size:18px;font-weight:700;color:var(--c)}.live:empty{display:none}.note{margin:0;font-size:14px;line-height:1.35;color:#51605a}.note button{border:0;padding:3px 0;background:none;color:var(--c);font:inherit;font-weight:700;text-decoration:underline}form{display:flex;gap:8px;align-items:center}input{flex:1;height:52px;border:1px solid #8b9a90;border-radius:26px;padding:4px 18px 0;font-size:17px;background:#fff;color:inherit}.mic,.send{display:grid;place-items:center;width:56px;height:56px;border:0;border-radius:50%;color:#fff;background:var(--a);flex:none;position:relative}.send{background:var(--c)}
.mic[data-on]::before{content:"";position:absolute;inset:0;border-radius:50%;background:var(--a);z-index:-1;animation:ring 1.3s ease-out infinite}.foot{position:relative;z-index:0}@keyframes ring{to{transform:scale(1.75);opacity:0}}@media(prefers-reduced-motion:reduce){.mic[data-on]::before{animation:none;transform:scale(1.18);opacity:.4}}.dots::after{content:"";animation:d 1.2s steps(4) infinite}@keyframes d{25%{content:"."}50%{content:".."}75%{content:"..."}}
@media(max-width:600px){.start{height:54px;padding:2px 20px 0 14px}.start span{display:none}:host{right:12px;bottom:calc(12px + var(--guide-lift,0px) + env(safe-area-inset-bottom))}:host([data-open]){left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom))}.panel{width:auto;max-height:min(66dvh,620px)}:host([data-scene]) .panel{max-height:38dvh}:host([data-scene]) .note{display:none}}
@media print{:host{display:none}}`;
const icon = (d) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const MIC = '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5"/>', SOUND = '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"/>', MUTE = '<path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>', CLOSE = '<path d="M6 6l12 12M18 6L6 18"/>', SEND = '<path d="M5 12h13M12.5 6l6 6-6 6"/>', STOPPED = '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>';
const host = h('nino-guide'), shadow = host.attachShadow({ mode: 'open' }), log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' }), live = h('p', { class: 'live', role: 'status' }), note = h('p', { class: 'note' }), box = h('input', { type: 'text', 'aria-label': 'Your question', placeholder: Rec ? 'Or type here' : 'Type your question', autocomplete: 'off', enterkeyhint: 'send', maxlength: 200 });
const CAN = !!(globalThis.MediaRecorder && navigator.mediaDevices && globalThis.Worker && globalThis.WebAssembly), mic = Rec || CAN ? h('button', { type: 'button', class: 'mic', onclick: listen }) : null, send = h('button', { class: 'send', 'aria-label': 'Send' }, icon(SEND)), soundB = h('button', { type: 'button', onclick: () => { mem.sound = !(mem.sound ?? !!Rec); if (!mem.sound) hush(); keep(); paint(); } }), title = h('b', {}, 'Voice guide', h('small', {}, 'Automated, not a person'));
const start = h('button', { type: 'button', class: 'start', onclick: () => { open(true); } }, icon(MIC), Rec ? 'Talk' : 'Ask', h('span', {}, 'to the guide')), form = h('form', { onsubmit: (e) => { e.preventDefault(); const t = box.value.trim(); if (t) { box.value = ''; void ask(t, t); } } }, mic, box, send), panel = h('section', { class: 'panel', 'aria-label': 'Voice guide', hidden: true }, h('header', {}, title, soundB, h('button', { type: 'button', 'aria-label': 'Close the guide', onclick: () => open(false) }, icon(CLOSE))), log, h('div', { class: 'foot' }, live, form, note));
shadow.append(h('style', {}, CSS), start, panel); if (S.color) host.style.setProperty('--guide-color', S.color); if (S.accent) host.style.setProperty('--guide-accent', S.accent); host.style.setProperty('--guide-font', S.font || getComputedStyle(document.body).fontFamily); if (S.lift) host.style.setProperty('--guide-lift', S.lift);
panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
box.addEventListener('input', () => paint());

const cfg = {}; // filled in once the data has loaded
const status = (t) => { live.textContent = t; };
function notice() {
  const offer = (label) => (cfg.ai && CAN ? h('button', { type: 'button', onclick: () => void turnOn('listen') }, label) : null);
  if (on.listen) note.replaceChildren('Your voice is turned into text on this device. ', Rec ? h('button', { type: 'button', onclick: () => { on.listen = false; want.set('listen', false); notice(); } }, 'Use the browser’s own instead') : '');
  else if (!Rec) note.replaceChildren('This browser can’t listen by itself. ', offer('Add listening on this device (46 MB)') ?? 'Type your question, or use Chrome, Edge or Safari.');
  else if (local) note.replaceChildren('Your voice is turned into text on this device.');
  else note.replaceChildren('Your browser may send what you say to its maker, such as Google or Apple, to turn it into text. This site doesn’t receive or keep it. ', offer('Keep it on this device (46 MB)') ?? '');
}
function paint() {
  const on = !!rec, talk = !on && speaking > 0 && synth?.speaking, sound = mem.sound ?? !!Rec; if (mic) { mic.toggleAttribute('data-on', on); mic.setAttribute('aria-label', on ? 'Stop listening' : 'Talk'); mic.replaceChildren(icon(on ? STOPPED : MIC)); mic.hidden = !!box.value || (!Rec && !on.listen); } send.hidden = !!mic && !mic.hidden; void talk;
  soundB.replaceChildren(icon(sound ? SOUND : MUTE)); soundB.setAttribute('aria-label', 'Read answers aloud'); soundB.setAttribute('aria-pressed', String(sound)); soundB.hidden = !synth;
}
const TIPS = ['3 bedrooms under $450,000', 'Homes near the train in Palatine', 'What did 1343 East Dorothy Drive sell for?', 'Take me inside'];
const tips = () => h('div', { class: 'row' }, TIPS.map((t) => h('button', { type: 'button', onclick: () => void ask(t, t) }, t)));
const card = (x) => h('a', { href: link('home', x) }, h('img', { src: new URL(x.img, S.data).href, alt: `3D view of the sample home on ${x.street}`, width: 640, height: 360 }), h('b', {}, money(x.price)), `${x.beds} bed, ${x.baths} bath, ${x.sqft.toLocaleString('en-US')} sq ft`, h('br'), x.street);
const put = (...el) => { log.append(...el); requestAnimationFrame(() => { log.scrollTop = Math.max(0, el[0].offsetTop - log.offsetTop - 14); }); };
function open(on) {
  mem.open = on; keep(); panel.hidden = !on; start.hidden = on; host.toggleAttribute('data-open', on); host.toggleAttribute('data-scene', !!frame()); if (!on) { rec?.abort(); hush(); start.focus(); return; }
  notice(); paint(); askLocal().catch(() => {}); if (!log.childElementCount) { if (mem.log.length) { for (const [who, t] of mem.log) log.append(h('p', { class: who }, t)); requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); } else put(h('p', { class: 'it' }, `${Rec ? 'Tap the microphone and ask' : 'Ask'} for a home, a street or a price. Try one of these:`), tips()); }
  void load().then((d) => { cfg.ai = d.ai; notice(); void wake(); name.first = d.agent.first; title.lastChild.textContent = `Automated, not ${d.agent.first}`; }).catch(() => {}); (mic ?? box).focus({ preventScroll: true });
}

/** Answers a request, given as words or as a ready command. */
let busy = 0;
async function ask(what, shown, byVoice = false) {
  const mine = ++busy; hush(); status(''); if (shown) { put(h('p', { class: 'me' }, shown)); mem.log.push(['me', shown]); } const wait = h('p', { class: 'it dots', 'aria-hidden': 'true' }); const slow = setTimeout(() => log.append(wait), 250);
  let a, d; try { d = await load(); name.first = d.agent.first; let c = typeof what === 'string' ? read(what, d.places) : what;
    if (on.meaning && typeof what === 'string' && !['fairhousing', 'find', 'sold', 'facts'].includes(c.do)) { const near = await meaning(what).catch(() => null), m = near?.cmd, loose = ['search', 'market', 'contact', 'recent'].includes(c.do) && !c.where && !FILTERS.some((k) => c[k]); if (m && (c.do === 'unknown' || m.do === 'fairhousing' || (loose && near.sure && m.do !== c.do))) c = m.a != null ? { do: 'answer', n: m.a, text: what } : { ...c, ...m, text: what }; }
    a = await (DO[c.do] ?? DO.unknown)(d, c); } catch (e) { console.error(e); a = { say: 'I couldn’t load that. Check your connection and try again.' }; }
  clearTimeout(slow); wait.remove(); if (mine !== busy || a.quiet) return; if (a.homes?.length) mem.met = true;
  const p = h('p', { class: 'it' }, a.title ? h('b', {}, a.title) : null, a.say); log.append(p); if (a.homes?.length) log.append(h('div', { class: 'homes', tabindex: 0, role: 'group', 'aria-label': 'Homes' }, a.homes.map(card))); if (a.acts?.length) log.append(h('div', { class: 'row' }, a.acts.map(([t, to]) => (typeof to === 'string' ? h('a', { href: to }, t) : h('button', { type: 'button', onclick: to }, t))))); if (a.tips) log.append(tips());
  requestAnimationFrame(() => { const top = shown ? p.previousElementSibling ?? p : p; log.scrollTop = Math.max(0, top.offsetTop - 14); }); while (log.childElementCount > 40) log.firstChild.remove();
  mem.last = a.say; mem.log.push(['it', a.say]); mem.then = a.go ? a.then ?? null : null; keep();
  const aloud = mem.sound ?? byVoice; if (aloud) await speak(a.say); if (a.go && mine === busy) { if (!aloud) await new Promise((r) => setTimeout(r, 900)); if (mine === busy) location.href = a.go; }
}

document.body.append(host); synth?.getVoices(); paint(); if (mem.open && !(mem.then && frame() && innerWidth < 600)) open(true); // on a phone the 3D view needs the room
// Finish what was asked on the page before, once the 3D view answers
if (mem.then && frame()) { const cmd = mem.then; mem.then = null; keep(); (async () => { for (let i = 0; i < 12; i++) { if ((await drive(cmd, 8000))?.ok) return; await new Promise((t) => setTimeout(t, 1500)); } })(); }
window.ninoGuide = Object.assign(G, { open: () => open(true), ask: (t) => { open(true); return ask(t, t); } });
