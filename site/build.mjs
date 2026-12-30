// Builds the website around the 3D explorer. Run "npm run site"; the result is in dist-site/.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createServer } from 'vite';
import * as C from './content.mjs';

const out = 'dist-site', read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const S = read('site/settings.json'), A = S.agent;
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
cpSync('dist', `${out}/explore`, { recursive: true }); cpSync('site/public', out, { recursive: true }); cpSync('site/assets', `${out}/assets`, { recursive: true });
const photo = existsSync(`site/public/${A.photo}`) ? A.photo : '';

// The explorer takes the realtor's details from the same settings
writeFileSync(`${out}/explore/agent.json`, JSON.stringify({ demo: false, name: A.name, title: A.title, brokerage: A.brokerage, phone: A.phone, email: A.email, color: S.color, photo: photo && `../${photo}`, leads: A.leads }));
const noindex = S.preview ? '<meta name="robots" content="noindex,nofollow">' : '';
writeFileSync(`${out}/explore/index.html`, readFileSync(`${out}/explore/index.html`, 'utf8').replace('<head>', `<head>${noindex}`));

// ---- Data from the explorer
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { story } = await vite.ssrLoadModule('/src/story.ts'), { distance } = await vite.ssrLoadModule('/src/util.ts');
await vite.close();
const region = read('public/data/region.json');
const order = Object.keys(C.hoods), median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2)) : 0; };
const backYear = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
const hoods = order.map((id, k) => {
  const info = region.places.find((p) => p.id === id), d = read(`public/data/${id}.json`), rec = [];
  d.buildings.forEach((b) => { if (b.n && (b.f || b.s)) rec.push([b.n, k, b.f?.y ?? 0, b.f?.sf ?? 0, b.f?.bd ?? 0, (b.f?.ba ?? 0) + (b.f?.hb ?? 0) / 2, b.f?.st ?? '', Math.round(d.x + b.x), Math.round(d.z + b.z), (b.s ?? []).filter((s) => s[1] >= 50000).map(([t, p]) => [t.slice(0, 7), p])]); });
  const last = rec.flatMap((r) => r[9]).map((s) => s[0]).sort().at(-1) ?? '', sold = rec.filter((r) => r[9][0] && r[9][0][0] > backYear(last)).map((r) => ({ street: r[0], when: r[9][0][0], price: r[9][0][1], sf: r[3], y: r[2] })).sort((a, b) => b.when.localeCompare(a.when));
  const homes = d.listings.map((l, i) => ({ ...l, id: `${id}-${i}`, i, hood: id, name: info.name, town: info.town, year: d.buildings[l.b].f?.y, story: story(l, d.buildings[l.b]) }));
  return { id, name: info.name, town: info.town, ...C.hoods[id], homes, rec, last, sold, median: median(sold.map((s) => s.price)), built: median(rec.map((r) => r[2]).filter(Boolean)), size: median(rec.map((r) => r[3]).filter(Boolean)) };
});
const homes = hoods.flatMap((h) => h.homes), records = hoods.flatMap((h) => h.rec);
mkdirSync(`${out}/data`); writeFileSync(`${out}/data/records.json`, JSON.stringify({ hoods: hoods.map((h) => [h.id, h.name, h.town]), towns: Object.entries(C.towns).map(([id, t]) => [id, t.name]), homes: records }));


// ---- What the voice guide knows
const townId = (t) => t.toLowerCase().replace(/ /g, '-');
writeFileSync(`${out}/data/guide.json`, JSON.stringify({
  ai: existsSync('site/ai/out/worker.js') && existsSync('site/ai/vectors.json'), agent: { name: A.name, first: A.first, phone: A.phone }, asOf: C.market.asOf,
  towns: C.market.towns.map((t) => ({ id: townId(t.name), name: t.name, median: t.median, sales: t.sales, schools: C.towns[townId(t.name)].parts.find(([k]) => k === 'Schools')?.[1] })),
  hoods: hoods.map((h) => ({ id: h.id, name: h.name, town: townId(h.town), about: h.about, median: h.sold.length >= 5 ? h.median : 0, sold: h.sold.length, latest: h.sold.slice(0, 3).map((s) => [s.street, s.when, s.price]) })),
  homes: homes.map((h) => ({ id: h.id, i: h.i, hood: h.hood, town: townId(h.town), street: h.street, price: h.price, beds: h.beds, baths: h.baths, sqft: h.sqft, year: h.year, near: h.near, text: h.story.text, img: `../img/homes/${h.id}.webp` })),
}));
copyFileSync('shared/ask.js', `${out}/assets/ask.js`);

// ---- Building blocks
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), fill = (s) => esc(s.replaceAll('{first}', A.first));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), short = (n) => (n >= 1e6 ? `$${+(n / 1e6).toFixed(3)}M` : `$${Math.round(n / 1000)}K`);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], month = (s) => `${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`, day = (s) => `${month(s)}`.replace(' ', ` ${+s.slice(8)}, `);
const slug = (t) => t.toLowerCase().replace(/ /g, '-'), tel = A.phone.replace(/\D/g, '');
const facts = (h) => `${h.beds} bed, ${h.baths} bath, ${h.sqft.toLocaleString('en-US')} sq ft`;
const img = (r, name, alt, cls = '', eager = false) => `<img class="${cls}" src="${r}img/places/${name}.webp" srcset="${r}img/places/${name}-800.webp 800w, ${r}img/places/${name}.webp 1600w" sizes="${cls === 'full' ? '100vw' : '(max-width:700px) 100vw, 50vw'}" width="1600" height="900" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
const face = (r, cls = '') => (photo ? `<img class="face ${cls}" src="${r}${photo}" alt="${esc(A.name)}" width="300" height="300">` : `<span class="face ${cls}" aria-hidden="true">${A.name.split(' ').map((w) => w[0]).join('')}</span>`);
const ask = (about, label = `Ask ${A.first}`, cls = '') => `<button type="button" class="btn ${cls}" data-ask="${esc(about)}">${esc(label)}</button>`;
const card = (h, r) => `<article class="home" data-id="${h.id}" data-hood="${h.hood}" data-town="${slug(h.town)}" data-train="${h.near.some(([k, , m]) => k === 'Metra station' && m < 1207) ? 1 : 0}" data-price="${h.price}" data-beds="${h.beds}" data-sqft="${h.sqft}"><a href="${r}homes/${h.id}.html"><span class="pic"><img src="${r}img/homes/${h.id}.webp" width="640" height="360" alt="3D view of the sample home on ${esc(h.street)}" loading="lazy"><i>Sample listing</i></span><b>${money(h.price)}</b><span>${facts(h)}</span><span class="soft">${esc(h.street)}, ${esc(h.name)}</span></a><button type="button" class="save" data-save="${h.id}" aria-pressed="false" aria-label="Save the home on ${esc(h.street)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 20.5 4.2 12.8a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1z"/></svg></button></article>`;
const hoodCard = (h, r) => `<a class="hood" href="${r}neighborhoods/${h.id}.html">${img(r, `${h.id}-street`, `3D view of homes in ${h.name}`)}<b>${esc(h.name)}</b><span>${esc(h.kind)}</span></a>`;
const TOP = Math.max(...C.market.towns.map((t) => t.high));
const bars = (only) => `<div class="bars">${C.market.towns.map((t) => `<div class="row${only && only !== t.name ? ' dim' : ''}"><b>${t.name}</b><div class="track"><span style="left:${(t.low / TOP) * 100}%;width:${((t.high - t.low) / TOP) * 100}%"></span><i style="left:${(t.median / TOP) * 100}%"><em>${short(t.median)}</em></i></div><small>${t.sales} sales, ${short(t.low)} to ${short(t.high)}</small></div>`).join('')}</div><p class="note">The mark is the middle sale price. ${C.market.source}, published ${C.market.asOf}. Records run a few weeks to a few months behind closings.</p>`;
const soldTable = (list, r, hood) => `<div class="scroll"><table><thead><tr><th>Address</th><th>Sold</th><th class="num">Price</th></tr></thead><tbody>${list.map((s) => `<tr><td><a href="${r}living-neighborhood.html?find=${encodeURIComponent(s.street)}#${hood}">${esc(s.street)}</a></td><td>${month(s.when)}</td><td class="num">${money(s.price)}</td></tr>`).join('')}</tbody></table></div>`;
const lookup = (label, button) => `<form class="lookup" data-lookup role="search"><label for="q">${label}</label><div><input id="q" type="search" autocomplete="off" placeholder="Try “East Dorothy Drive”" role="combobox" aria-expanded="false" aria-controls="hits" aria-autocomplete="list"><button class="btn sale">${button}</button></div><ul id="hits" role="listbox" hidden></ul></form>`;
const contactForm = (id) => `<form class="contact" data-contact><p class="about" data-about hidden></p><div class="pair"><label for="${id}-name">Your name<input id="${id}-name" name="name" autocomplete="name" required></label><label for="${id}-reach">Phone or email<input id="${id}-reach" name="reach" required></label></div><label for="${id}-why">What is it about?<select id="${id}-why" name="why"><option>Buying</option><option>Selling</option><option>What my home is worth</option><option>A specific home</option><option>Something else</option></select></label><label for="${id}-msg">Message<textarea id="${id}-msg" name="msg" rows="4"></textarea></label><div class="acts"><button class="btn main" value="email">Write as email</button><button class="btn" value="text">Write as text</button></div><p class="note" data-done role="status">This opens your own email or messages app with everything filled in. Nothing is sent until you send it there.</p></form>`;

const NAV = [['search-homes.html', 'Homes for sale'], ['living-neighborhood.html', '3D neighborhoods'], ['communities.html', 'Towns'], ['buy.html', 'Buy'], ['sell.html', 'Sell'], ['home-value.html', 'My home'], ['market-intelligence.html', 'Market'], ['about.html', `About ${A.first}`]];
function page(file, title, desc, body, opt = {}) {
  const r = '../'.repeat(file.split('/').length - 1), b = typeof body === 'function' ? body(r) : body;
  const links = (cls) => NAV.map(([h, l]) => `<a href="${r}${h}"${h === (opt.nav ?? file) ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  mkdirSync(dirname(`${out}/${file}`), { recursive: true });
  writeFileSync(`${out}/${file}`, `<!DOCTYPE html>
<html lang="en" style="--sign:${S.color}">
<head>
<meta charset="utf-8">${noindex}
<title>${esc(title)}${file === 'index.html' ? '' : ` | ${esc(S.siteName)}`}</title>
<meta name="description" content="${esc(desc)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="${S.color}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${S.color}"/><path d="M6 16 16 7l10 9v9H19v-6h-6v6H6z" fill="#fff"/></svg>`)}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Overpass:wght@400;600;700;800&display=swap">
<link rel="stylesheet" href="${r}assets/site.css">
</head>
<body class="${opt.cls ?? ''}"${opt.film ? ' data-film="1"' : ''} data-root="${r}" data-email="${esc(A.email)}" data-tel="${tel}" data-first="${esc(A.first)}" data-leads="${esc(A.leads)}">
<a class="skip" href="#main">Skip to content</a>
${S.preview ? `<p class="preview">Design preview with sample listings. The live site is <a href="${S.liveSite}">${S.liveSite.replace('https://', '')}</a>.</p>` : ''}
${opt.plain ? '' : `<header class="top"><a class="logo" href="${r}index.html">${esc(S.siteName)}</a><nav class="wide" aria-label="Main">${links()}</nav><button type="button" class="btn main call" data-ask="">Contact</button><details class="menu"><summary>Menu</summary><nav aria-label="Main">${links()}<a href="${r}contact.html">Contact</a></nav></details></header>`}
<main id="main">${b}</main>
${opt.bare ? '' : `<footer><div class="in"><div class="who">${face(r)}<div><b>${esc(A.name)}</b><span>${esc(A.brokerage)}</span><span>${esc(A.office)}</span><a href="tel:${tel}">${A.phone}</a><a href="mailto:${A.email}">${A.email}</a></div></div>
<nav aria-label="Footer">${[...NAV.slice(0, 7), ['recently-sold.html', 'Recently sold'], ['resources-faq.html', 'Questions and answers'], ['client-stories.html', 'Client stories'], ['contact.html', 'Contact'], ['privacy.html', 'Privacy and disclosures']].map(([h, l]) => `<a href="${r}${h}">${l}</a>`).join('')}<a href="${r}listing-pitch.html">For ${A.first}: listing pitch</a><a href="${A.brokerageSite}">Compass site</a><a href="${A.reviews}">Google reviews</a></nav>
<p>Equal Housing Opportunity. Homes marked “Sample listing” are invented and not for sale. Sale records: Cook County Assessor. Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="https://docs.overturemaps.org/attribution/">Overture Maps</a>.</p></div></footer>`}
${opt.plain ? '' : `<nav class="bar" aria-label="Quick links"><a href="${r}search-homes.html">Homes</a><a href="${r}living-neighborhood.html">3D view</a><a href="${r}home-value.html">My home</a><a href="tel:${tel}">Call</a></nav>`}
<dialog id="ask" aria-labelledby="ask-h"><div class="dtop"><h2 id="ask-h">Contact ${esc(A.first)}</h2><button type="button" class="x" data-close aria-label="Close">×</button></div>${contactForm('d')}<p class="note">Or call <a href="tel:${tel}">${A.phone}</a>.</p></dialog>
<script src="${r}assets/site.js" defer></script>${opt.plain ? '' : `<script type="module" src="${r}assets/voice.js"></script>`}${opt.pitch ? `<script src="${r}assets/value.js" defer></script><script src="${r}assets/pitch.js" defer></script>` : ''}
</body>
</html>
`);
}
const quote = ([n, k, t, src]) => `<blockquote><p>${esc(t)}</p><footer><b>${esc(n)}</b>, ${k.toLowerCase()} <span>From ${src}</span></footer></blockquote>`;
const band = (inner, cls = '') => `<section class="band ${cls}"><div class="in">${inner}</div></section>`;
const head = (h, p = '', link = '') => `<div class="head"><div><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}</div>${link}</div>`;
const askBand = (h, p, about, r) => band(`<div class="askrow">${face(r, 'big')}<div><h2>${h}</h2><p>${p}</p><div class="acts">${ask(about, `Write to ${A.first}`, 'white')}<a class="btn line" href="tel:${tel}">Call ${A.phone}</a></div></div></div>`, 'green');

// ---- Articles: full ones once imported, links to the live site until then
// Leaves out pages that are empty on the live site, and one that is an instruction to the realtor
const full = existsSync('site/articles.json') ? read('site/articles.json').filter((a) => a.blocks.length && !/Google Review Campaign/.test(a.title)).map((a) => ({ ...a, title: a.title.replace(` — With ${A.name}`, '') })) : null;
const arts = full ? full.map((a) => ({ date: a.date, title: a.title, lead: a.lead, href: `articles/${a.slug}.html` })) : C.articles.map(([date, title, s]) => ({ date, title, href: `${S.liveSite}/articles/${s}` }));
// Every titled part of an article, cut to a few sentences the voice guide can say
{
  const cut = (t) => { let o = ''; for (const x of t.match(/[^.!?]+(?:[.!?](?=[\w])[^.!?]*)*[.!?]+["”’)]*\s*/g) ?? [t]) { if (o && (o + x).length > 360) break; o += x; } return o.trim(); };
  const text = (b) => (Array.isArray(b[1]) ? '' : String(b[1])), parts = [];
  for (const a of full ?? []) a.blocks.forEach((b, i) => { const n = a.blocks[i + 1]; if (/^h/.test(b[0]) && n?.[0] === 'p' && text(n).length > 60 && !/testimonial|review|about michael|contact|call to action|disclaimer/i.test(text(b))) parts.push([text(b).replace(/^Q: ?/, ''), cut(text(n).replace(/^A: ?/, '')), `articles/${a.slug}.html`]); });
  // Left out: schools and who an area suits (fair housing), and a wrong legal claim in one article (Illinois sellers aren't required to have a lawyer)
  const skip = /school|fremd|\bsafe\b|safest|crime|famil(y|ies)|demographic|requires legal representation/i; for (let i = parts.length; i--;) if (skip.test(parts[i][0] + parts[i][1])) parts.splice(i, 1);
  for (const h of hoods) parts.push([`Buying in ${h.name}`, h.buy, `neighborhoods/${h.id}.html`]);
  for (const [g, at] of [[C.buy, 'buy.html'], [C.sell, 'sell.html']]) for (const [q, t] of [...g.faq, ...g.steps]) parts.push([q, t.replaceAll('{first}', A.first), at]);
  writeFileSync(`${out}/data/guide-answers.json`, JSON.stringify([...C.faq.flatMap(([, l]) => l.map(([q, t]) => [q, t.replaceAll('{first}', A.first), 'resources-faq.html'])), ...parts])); console.log(parts.length, 'passages for the guide');
  // The optional AI (site/ai), when it has been built
  if (existsSync('site/ai/out/worker.js') && existsSync('site/ai/vectors.json')) {
    const { items } = await import('./ai/meaning.mjs'), v = read('site/ai/vectors.json'), all = items(read(`${out}/data/guide-answers.json`)), known = all.filter(([t]) => v[t]); if (known.length < all.length) console.log(`${all.length - known.length} new answers aren't in the AI's examples yet: run "npm run vectors" in site/ai`);
    cpSync('site/ai/out', `${out}/assets/ai`, { recursive: true }); writeFileSync(`${out}/data/guide-meaning.json`, JSON.stringify({ commands: known.map(([, c]) => c), vectors: Buffer.concat(known.map(([t]) => Buffer.from(v[t], 'base64'))).toString('base64') })); console.log('AI options included');
  }
}
const artList = (list, r) => `<ul class="arts">${list.map((a) => `<li><a href="${a.href.startsWith('http') ? '' : r}${a.href}"><time datetime="${a.date}">${day(a.date)}</time><b>${esc(a.title)}</b></a></li>`).join('')}</ul>`;

// ---- Pages
const pick = ['winston-park-0', 'arlington-heights-0', 'reseda-0', 'mount-prospect-0', 'plum-grove-estates-0', 'downtown-palatine-2', 'dawngate-0', 'rolling-meadows-0'].map((id) => homes.find((h) => h.id === id));
page('index.html', `${A.name}, ${S.towns.slice(0, 2).join(' and ')} real estate`, S.intro, (r) => `
<section class="hero">${img(r, 'downtown-palatine-air', '3D view over downtown Palatine in late afternoon light', 'full', true)}<div class="in"><div class="sign"><h1>${esc(S.headline)}</h1><p>${esc(S.intro)}</p>${lookup('Search a street, address or neighborhood', 'Search')}<div class="chips">${S.towns.map((t) => `<a href="${r}towns/${slug(t)}.html">${t}</a>`).join('')}</div></div></div></section>
${band(`${head('Walk the block before you visit', 'Real streets, real house outlines and every address, in 3D. Walk or drive, change the season, click any house to see when it was built and what it sold for.')}<div class="stage" data-stage="explore/#winston-park">${img(r, 'winston-park-street', 'Street-level 3D view in Winston Park')}<div class="play"><button type="button" class="btn sale" data-play>Start in Winston Park</button><a class="btn white" href="${r}living-neighborhood.html">See all four towns</a></div></div>`)}
${band(`${head('Homes for sale', 'Step inside, stand out front, check the payment.', `<a class="more" href="${r}search-homes.html">All ${homes.length} homes</a>`)}<div class="shelf" tabindex="0" aria-label="Homes for sale">${pick.map((h) => card(h, r)).join('')}</div><p class="note">These are invented listings that show how the site works. Nothing here is for sale.</p>`, 'tint')}
${band(`${head('What homes really sold for', 'Recorded sales, not asking prices.', `<a class="more" href="${r}recently-sold.html">Recent sales by street</a>`)}${bars()}`)}
${band(`${head('Eight neighborhoods to walk', 'Each guide has recorded sales, buying and selling tips and the streets in 3D.', `<a class="more" href="${r}communities.html">All towns</a>`)}<div class="hoods">${hoods.map((h) => hoodCard(h, r)).join('')}</div>`, 'tint')}
${band(`<div class="split"><div><h2>What did your neighbors’ homes sell for?</h2><p>Type your address. You’ll see what the county has on record for your home and what similar homes nearby sold for. No made-up estimate, and nothing to sign up for.</p><a class="btn sale" href="${r}home-value.html">Look up my home</a></div>${img(r, 'reseda-street', 'Street-level 3D view in Reseda')}</div>`, 'green')}
${band(`<div class="split agent"><div>${face(r, 'huge')}</div><div><h2>${esc(A.name)}</h2><p>${esc(S.bioShort)}</p><dl class="figs">${S.figures.map(([a, b]) => `<div><dt>${esc(b)}</dt><dd>${esc(a)}</dd></div>`).join('')}</dl><div class="acts">${ask('', `Write to ${A.first}`, 'main')}<a class="btn" href="${r}about.html">More about ${A.first}</a></div></div></div><div class="quotes">${C.stories.slice(0, 2).map(quote).join('')}</div>`)}
${band(`${head('Latest from the market', '', `<a class="more" href="${r}market-intelligence.html">All market insights</a>`)}${artList(arts.slice(0, 3), r)}`, 'tint')}
${askBand('Ask about any house or street', 'You don’t have to be ready to move.', '', r)}`);

page('living-neighborhood.html', 'The Living Neighborhood', 'Walk and drive real streets in Palatine, Rolling Meadows, Arlington Heights and Mount Prospect in 3D.', () => '<h1 class="vh">The Living Neighborhood</h1><iframe id="world" title="3D neighborhood explorer" allow="fullscreen" data-src="explore/"></iframe><noscript><p class="in">The 3D view needs JavaScript.</p></noscript>', { cls: 'full3d', bare: true });

page('search-homes.html', 'Homes for sale', 'Browse sample homes by neighborhood, price and bedrooms, then see each one in 3D.', (r) => `
${band(`<h1>Homes for sale</h1><p class="lead">Sample listings on real streets, each one with its own 3D view and rooms to walk through.</p>
<form class="filters" id="filters"><label for="f-hood">Where<select id="f-hood"><option value="">All four towns</option>${S.towns.map((t) => `<optgroup label="${t}"><option value="${slug(t)}">All of ${t}</option>${hoods.filter((h) => h.town === t).map((h) => `<option value="${h.id}">${h.name}</option>`).join('')}</optgroup>`).join('')}</select></label><label for="f-max">Up to<select id="f-max"><option value="">Any price</option>${[300, 350, 400, 450, 500, 600, 800, 1000].map((n) => `<option value="${n * 1000}">${short(n * 1000)}</option>`).join('')}</select></label><label for="f-beds">Bedrooms<select id="f-beds"><option value="">Any</option>${[2, 3, 4, 5].map((n) => `<option value="${n}">${n} or more</option>`).join('')}</select></label><label for="f-sort">Sort<select id="f-sort"><option value="price">Lowest price</option><option value="-price">Highest price</option><option value="-sqft">Largest</option></select></label><label class="check" for="f-near"><input type="checkbox" id="f-near"> Near a train</label><label class="check" for="f-saved"><input type="checkbox" id="f-saved"> Saved only</label></form>
<div class="found"><p id="count" role="status">${homes.length} homes</p><button type="button" class="btn" id="send-saved" hidden>Ask ${A.first} about my saved homes</button></div>
<div class="grid" id="results">${[...homes].sort((a, b) => a.price - b.price).map((h) => card(h, r)).join('')}</div><p id="none" class="empty" hidden>No homes match. Try a higher price or another neighborhood.</p>
<p class="note">Prices, rooms and sizes are invented. For homes that are really on the market today, use <a href="${A.listingSearch}">${A.first}’s live search</a>.</p>`)}
${askBand(`Not seeing the right one?`, `Tell ${A.first} what you want, and hear about new homes that fit.`, 'New homes that fit what I want', r)}`);

for (const h of homes) {
  const hood = hoods.find((x) => x.id === h.hood), title = `${money(h.price)}, ${h.street}`;
  page(`homes/${h.id}.html`, title, `Sample listing: ${facts(h)} on ${h.street} in ${h.name}.`, (r) => `
${band(`<p class="crumb"><a href="${r}search-homes.html">Homes for sale</a> › <a href="${r}neighborhoods/${h.hood}.html">${esc(h.name)}</a></p>
<div class="stage" data-stage="explore/?home=${h.i}#${h.hood}"><img src="${r}img/homes/${h.id}.webp" width="640" height="360" alt="3D view of the sample home on ${esc(h.street)}" fetchpriority="high"><i class="flag">Sample listing</i><div class="play"><button type="button" class="btn sale" data-play>See it in 3D</button></div></div>
<div class="detail"><div><h1>${money(h.price)}</h1><p class="lead">${esc(h.street)}, ${esc(h.town)}</p><dl class="figs"><div><dt>Bedrooms</dt><dd>${h.beds}</dd></div><div><dt>Bathrooms</dt><dd>${h.baths}</dd></div><div><dt>Square feet</dt><dd>${h.sqft.toLocaleString('en-US')}</dd></div></dl>
<h2>${esc(h.story.headline)}</h2><p>${esc(h.story.text)}</p><ul class="ticks">${h.story.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul><a class="inside" href="${r}living-neighborhood.html?home=${h.i}#${h.hood}">${img(r, 'winston-park-inside', 'Sample living room with a fireplace, sofa and large window')}<b>Step inside</b><span class="soft">Walk through the living room, kitchen and bedrooms in 3D. The rooms are samples.</span></a><h2>Close by</h2><ul class="near">${h.near.map(([k, n, m]) => `<li><span>${esc(n)} <em>${esc(k.toLowerCase().replace('metra', 'Metra'))}</em></span><b>${distance(m)}</b></li>`).join('')}</ul><p class="note">Distances are in a straight line.</p>
<h2>What sold nearby</h2><p>${hood.sold.length} homes in ${esc(h.name)} have a recorded sale in the 12 months to ${month(hood.last)}, with a middle price of ${money(hood.median)}.</p>${soldTable(hood.sold.slice(0, 5), r, h.hood)}</div>
<aside><div class="box"><h2>Open house</h2><p>${esc(h.story.openHouse)} <span class="soft">(sample)</span></p>${ask(`The sample home on ${h.street}, ${h.name}, ${money(h.price)}`, 'Ask for a showing', 'main')}<button type="button" class="btn" data-save="${h.id}" data-text aria-pressed="false">Save this home</button></div>
<form class="box pay" data-pay="${h.price}"><h2>Monthly payment</h2><output id="pay-total" for="pay-down pay-rate pay-tax pay-fee"></output><label for="pay-down">Down payment <span data-v="down"></span><input id="pay-down" type="range" min="0" max="50" step="1" value="20"></label><label for="pay-rate">Loan rate, %<input id="pay-rate" type="number" inputmode="decimal" min="0" max="20" step="0.05" value="6.5"></label><label for="pay-tax">Property tax per year, % of price<input id="pay-tax" type="number" inputmode="decimal" min="0" max="6" step="0.1" value="2.3"></label><label for="pay-fee">Association fee per month, $<input id="pay-fee" type="number" inputmode="numeric" min="0" step="5" value="0"></label><p class="note">30-year loan. The rate and tax are example figures to change, not a quote. Insurance isn’t included.</p></form></aside></div>
<p class="note">The price, rooms, description and open house are invented for this preview. This home is not for sale.</p>`)}
${band(`${head(`More in ${esc(h.name)}`, '', `<a class="more" href="${r}neighborhoods/${h.hood}.html">About the neighborhood</a>`)}<div class="shelf" tabindex="0" aria-label="More homes">${hood.homes.filter((x) => x.i !== h.i).slice(0, 6).map((x) => card(x, r)).join('')}</div>`, 'tint')}`, { nav: 'search-homes.html' });
}

page('communities.html', 'Towns and neighborhoods', 'Palatine, Rolling Meadows, Arlington Heights and Mount Prospect, with a guide to each neighborhood.', (r) => `
${band(`<h1>Towns and neighborhoods</h1><p class="lead">Prices and pace change from one subdivision to the next. Pick a town, then walk its streets.</p><div class="townrows">${Object.entries(C.towns).map(([id, t]) => `<section class="townrow"><a href="${r}towns/${id}.html">${img(r, t.image, `3D view over ${t.name}`)}</a><div><h2><a href="${r}towns/${id}.html">${t.name}</a></h2><p>${esc(t.lead)}</p><ul class="links">${hoods.filter((h) => h.town === t.name).map((h) => `<li><a href="${r}neighborhoods/${h.id}.html">${h.name}</a></li>`).join('')}</ul></div></section>`).join('')}</div>`)}
${band(`${head('How the four towns compare')}${bars()}`, 'tint')}
${askBand('Not sure which one fits?', `Tell ${A.first} what matters to you: the train, the yard, the schools or the price.`, 'Which neighborhood would suit me', r)}`);

for (const [id, t] of Object.entries(C.towns)) {
  const mine = hoods.filter((h) => h.town === t.name);
  page(`towns/${id}.html`, `${t.name}, Illinois`, t.lead, (r) => `
<section class="hero low">${img(r, t.image, `3D view over ${t.name}`, 'full', true)}<div class="in"><div class="sign"><h1>${t.name}</h1><p>${esc(t.lead)}</p><div class="acts"><a class="btn sale" href="${r}living-neighborhood.html#${id}">Fly over ${t.name}</a></div></div></div></section>
${band(`<div class="parts">${t.parts.map(([a, b]) => `<section><h2>${a}</h2><p>${esc(b)}</p></section>`).join('')}</div>`)}
${band(`${head(`What homes sold for in ${t.name}`, '', `<a class="more" href="${r}recently-sold.html">Recent sales by street</a>`)}${bars(t.name)}`, 'tint')}
${band(`${head(mine.length > 1 ? 'Neighborhoods to walk' : 'Start here')}<div class="hoods">${mine.map((h) => hoodCard(h, r)).join('')}</div>`)}
${band(`${head(`Homes in ${t.name}`, '', `<a class="more" href="${r}search-homes.html">All homes</a>`)}<div class="shelf" tabindex="0" aria-label="Homes in ${t.name}">${mine.flatMap((h) => h.homes.slice(0, mine.length > 1 ? 2 : 8)).map((h) => card(h, r)).join('')}</div>`, 'tint')}
${askBand(`Thinking about ${t.name}?`, `Ask ${A.first} what is selling on the streets you like.`, `Living in ${t.name}`, r)}`, { nav: 'communities.html' });
}

for (const h of hoods) page(`neighborhoods/${h.id}.html`, `${h.name}${h.name.includes(h.town) ? '' : `, ${h.town}`}`, h.about, (r) => `
<section class="hero low">${img(r, `${h.id}-street`, `Street-level 3D view in ${h.name}`, 'full', true)}<div class="in"><div class="sign"><p class="crumb"><a href="${r}towns/${slug(h.town)}.html">${h.town}</a></p><h1>${h.name}</h1><p>${esc(h.kind)}</p><div class="acts"><a class="btn sale" href="${r}living-neighborhood.html#${h.id}">Walk these streets in 3D</a></div></div></div></section>
${band(`<p class="lead">${esc(h.about)}</p><dl class="figs four">${[[money(h.median), `middle price of ${h.sold.length} recorded sales in the 12 months to ${month(h.last)}`], [h.began ?? h.built, h.began ? 'building began' : 'typical year built'], [`${h.size.toLocaleString('en-US')} sq ft`, 'typical house size']].map(([a, b]) => `<div><dt>${b}</dt><dd>${a}</dd></div>`).join('')}</dl><div class="parts"><section><h2>If you’re buying</h2><p>${esc(h.buy)}</p></section><section><h2>If you’re selling</h2><p>${esc(h.sell)}</p></section></div>`)}
${band(`${head(`Homes in ${h.name}`)}<div class="shelf" tabindex="0" aria-label="Homes in ${h.name}">${h.homes.map((x) => card(x, r)).join('')}</div>`, 'tint')}
${band(`${head('Sold recently', 'Choose an address to see the house in 3D.', `<a class="more" href="${r}recently-sold.html#${h.id}">All recent sales</a>`)}${soldTable(h.sold.slice(0, 8), r, h.id)}<p class="note">Cook County Assessor records for the streets in our 3D map. They run a few months behind, and sales between family members may still be included.</p>`)}
${askBand(`Own a home in ${h.name}?`, 'Look up what similar homes nearby sold for, or ask directly.', `My home in ${h.name}`, r)}`, { nav: 'communities.html' });

const steps = (g) => `<ol class="steps">${g.steps.map(([a, b]) => `<li><h2>${esc(a)}</h2><p>${fill(b)}</p></li>`).join('')}</ol><div class="qa">${g.faq.map(([q, a]) => `<details open><summary>${esc(q)}</summary><p>${fill(a)}</p></details>`).join('')}</div>`;
page('buy.html', C.buy.title, fill(C.buy.lead), (r) => `<section class="hero low">${img(r, 'mount-prospect-street', 'Street-level 3D view in Mount Prospect', 'full', true)}<div class="in"><div class="sign"><h1>${C.buy.title}</h1><p>${fill(C.buy.lead)}</p><div class="acts"><a class="btn sale" href="${r}search-homes.html">See homes</a>${ask('Buying a home', `Tell ${A.first} what you want`, 'white')}</div></div></div></section>${band(steps(C.buy))}${askBand('Ready to start?', 'Say where, how much and when. That’s enough for a first conversation.', 'Buying a home', r)}`);
page('sell.html', C.sell.title, fill(C.sell.lead), (r) => `<section class="hero low">${img(r, 'arlington-heights-street', 'Street-level 3D view in Arlington Heights', 'full', true)}<div class="in"><div class="sign"><h1>${C.sell.title}</h1><p>${fill(C.sell.lead)}</p><div class="acts"><a class="btn sale" href="${r}home-value.html">Look up my home</a>${ask('Selling my home', `Talk to ${A.first}`, 'white')}</div></div></div></section>${band(steps(C.sell))}${askBand('Thinking about listing?', `${A.first} can tell you where your home stands before you decide anything.`, 'Selling my home', r)}`);

page('home-value.html', 'What’s my home worth?', 'Look up your address: county facts, past sales and what similar homes nearby sold for.', (r) => `
${band(`<h1>What’s my home worth?</h1><p class="lead">Start with what similar homes near you really sold for. Then ask ${A.first} for the part no website can see: condition, updates and what you’re competing with this week.</p>${lookup('Your address', 'Look it up')}<p class="note">Covers ${records.length.toLocaleString('en-US')} homes in ${hoods.length} neighborhoods. If yours isn’t in the list, <button type="button" class="linkish" data-ask="What my home is worth">ask ${A.first}</button>.</p><div id="report" aria-live="polite"></div>`)}
${band(`${head(`What ${A.first} looks at`)}<ul class="ticks wide">${['Condition and what has been updated', 'Recent sales in your subdivision', 'Homes competing with yours right now', 'Floor plan, lot and position', 'Property taxes and monthly cost', 'Your timing, and what buyers want'].map((x) => `<li>${x}</li>`).join('')}</ul>`, 'tint')}
${askBand('Want a real answer?', 'Send your address and what you’ve updated.', 'What my home is worth', r)}`);

page('recently-sold.html', 'Recently sold', 'Recorded home sales by street in eight northwest suburban neighborhoods.', (r) => `
${band(`<h1>Recently sold</h1><p class="lead">Recorded sales on the streets in our 3D map, newest first. Choose an address to see the house. These are public records, not ${A.first}’s own sales.</p><nav class="chips dark" aria-label="Neighborhoods">${hoods.map((h) => `<a href="#${h.id}">${h.name}</a>`).join('')}</nav>`)}
${hoods.map((h, i) => `<section class="band ${i % 2 ? '' : 'tint'}" id="${h.id}"><div class="in">${head(h.name, `${h.sold.length} recorded sales in the 12 months to ${month(h.last)}. Middle price ${money(h.median)}.`)}${soldTable(h.sold.slice(0, 12), r, h.id)}${h.sold.length > 12 ? `<details class="rest"><summary>Show ${h.sold.length - 12} more</summary>${soldTable(h.sold.slice(12), r, h.id)}</details>` : ''}</div></section>`).join('')}
${band(`<p class="note">Source: Cook County Assessor. Records run a few months behind closings, and sales between family members may still be included. Always check an address with the county before relying on it.</p>`)}`, { nav: 'market-intelligence.html' });

page('market-intelligence.html', 'Market insights', 'Recorded sale prices in four northwest suburbs and articles about buying and selling here.', (r) => `
${band(`<h1>Market insights</h1><p class="lead">Palatine had the lowest middle price of the four towns, ${money(C.market.towns[0].median)}, and the most sales, ${C.market.towns[0].sales}.</p>${bars()}<div class="acts"><a class="btn main" href="${r}recently-sold.html">Recent sales by street</a><a class="btn" href="${r}home-value.html">Look up my home</a></div>`)}
${band(`${head('Articles', full ? '' : 'These open on the live site for now.')}${artList(arts, r)}`, 'tint')}`);
if (full) for (const a of full) page(`articles/${a.slug}.html`, a.title, a.lead ?? a.title, (r) => `${band(`<p class="crumb"><a href="${r}market-intelligence.html">Market insights</a></p><article class="prose"><h1>${esc(a.title)}</h1><p class="soft">By ${esc(A.name)}, ${day(a.date)}. Prices and counts are from that date.</p>${a.blocks.map(([k, t]) => (k === 'li' ? `<ul><li>${esc(t)}</li></ul>` : `<${k}>${esc(t)}</${k}>`)).join('').replaceAll('</ul><ul>', '')}</article>`)}${askBand('Have a question about this?', 'Ask about your own street.', a.title, r)}`, { nav: 'market-intelligence.html' });

page('about.html', `About ${A.name}`, S.bioShort, (r) => `
${band(`<div class="split agent"><div>${face(r, 'huge')}</div><div><h1>${esc(A.name)}</h1><p class="lead">${esc(S.bioShort)}</p><p>${esc(A.title)}, ${esc(A.brokerage)}</p><div class="acts">${ask('', `Write to ${A.first}`, 'main')}<a class="btn" href="tel:${tel}">Call ${A.phone}</a></div></div></div>`)}
${band(`${head('Recognition')}<dl class="awards">${S.awards.map(([y, n, t]) => `<div><dd>${y}</dd><dt>${esc(n)}</dt><p>${esc(t)}</p></div>`).join('')}</dl>`, 'tint')}
${band(`${head('Six commitments', 'They spell CLIENT, and they apply to every sale.')}<ul class="client">${S.values.map((v) => `<li><b>${v[0]}</b>${v}</li>`).join('')}</ul>`)}
${band(`${head('What clients say', '', `<a class="more" href="${r}client-stories.html">All client stories</a>`)}<div class="quotes">${C.stories.slice(1, 3).map(quote).join('')}</div>`, 'tint')}
${askBand('Reach Michael directly'.replace('Michael', A.first), 'By phone, text or email.', '', r)}`);
page('client-stories.html', 'Client stories', `What clients say about working with ${A.name}.`, (r) => `${band(`<h1>Client stories</h1><p class="lead">In their own words. ${A.first} averages 5.0 across 16 <a href="${A.reviews}">Google reviews</a>.</p><div class="quotes all">${C.stories.map(quote).join('')}</div>`)}${askBand('Tell us what you’re planning', 'Buying, selling or only curious.', '', r)}`, { nav: 'about.html' });
page('resources-faq.html', 'Questions and answers', 'Plain answers about prices, buying and selling in Palatine and nearby towns.', (r) => `${band(`<h1>Questions and answers</h1><p class="lead">General information, not legal, tax or lending advice.</p>${C.faq.map(([g, list]) => `<h2>${g}</h2><div class="qa">${list.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${fill(a)}</p></details>`).join('')}</div>`).join('')}`)}${askBand('Still wondering?', `Ask ${A.first} anything about the area.`, '', r)}`, { nav: 'market-intelligence.html' });
page('contact.html', 'Contact', `Call, text or write to ${A.name}.`, () => band(`<div class="split even"><div><h1>Contact ${A.first}</h1><dl class="reach"><div><dt>Call or text</dt><dd><a href="tel:${tel}">${A.phone}</a></dd></div><div><dt>Email</dt><dd><a href="mailto:${A.email}">${A.email}</a></dd></div><div><dt>Office</dt><dd><a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(A.office)}">${esc(A.office)}</a></dd></div></dl></div><div class="box">${contactForm('c')}</div></div>`));
page('privacy.html', 'Privacy and disclosures', 'How this site handles your information, and required real estate disclosures.', () => band(`<article class="prose"><h1>Privacy and disclosures</h1><h2>Equal Housing Opportunity</h2><p>${esc(A.name)} is committed to Fair Housing principles and does not discriminate on the basis of race, color, religion, sex, handicap, familial status or national origin.</p><h2>Your information</h2><p>This site has no accounts and doesn’t track you. The contact form writes a message in your own email or messages app, so nothing reaches ${A.first} until you send it. What you send is used only to answer you and is not sold. Homes you save stay in this browser. To have your information removed, write to <a href="mailto:${A.email}">${A.email}</a> or call ${A.phone}. Fonts are loaded from Google.</p><h2>Voice guide</h2><p>The guide is automated and answers from this site’s own data. It listens only after you tap the microphone. Your browser may send that sound to its maker, such as Google or Apple, to turn it into text, under that company’s privacy terms. This site doesn’t receive or keep it. What you ask is kept in the open tab and is gone when you close it.</p><h2>Listings</h2><p>Homes marked “Sample listing” are invented to show how the site works. Their prices, rooms, descriptions and open houses are not real, and the homes are not for sale.</p><h2>Sale records and house facts</h2><p>These come from the Cook County Assessor’s public data. They can be late, incomplete or wrong. Nothing here is an appraisal.</p><h2>General information only</h2><p>Guides and market information are general education, not legal, tax, lending or inspection advice. Speak with a licensed professional about your own transaction.</p><h2>Brokerage</h2><p>${esc(A.name)}, ${esc(A.brokerage)}. ${esc(A.office)}.</p></article>`));

// ---- Listing pitch: a tool for the realtor, and the page it makes for one seller
page('listing-pitch.html', 'Listing pitch', `Type an address and get a page that shows the seller how ${A.first} would sell the home.`, (r) => `
${band(`<h1>Listing pitch</h1><p class="lead">Type the seller’s address. You get a link to a page about their home: ${S.film ? 'a 3D flyover' : 'a 3D view'}, nearby sales on a map, a price range and your plan to sell it.</p>${lookup('The seller’s address', 'Start')}<p class="note">Covers ${records.length.toLocaleString('en-US')} homes in ${hoods.length} neighborhoods.</p>`)}
<form id="maker" class="band tint" hidden><div class="in"><div class="head"><div><h2 id="m-home"></h2><p id="m-facts"></p></div></div>
<div class="detail"><div><h2>Similar homes that sold nearby</h2><p>Untick any that don’t compare. The page shows the ones you keep.</p><div id="m-comps"></div></div>
<aside><div class="box"><h2>Price range</h2><p class="range" id="m-range" aria-live="polite"></p><p class="note" id="m-why"></p><div class="pair"><label for="m-low">Your own low, $<input id="m-low" inputmode="numeric" autocomplete="off"></label><label for="m-high">Your own high, $<input id="m-high" inputmode="numeric" autocomplete="off"></label></div></div>
<div class="box"><h2>Make it personal</h2><label for="m-to">Prepared for<input id="m-to" autocomplete="off" maxlength="60" placeholder="The Miller family"></label><label for="m-note">A line from you<textarea id="m-note" rows="3" maxlength="280" placeholder="Thanks for having me over on Tuesday."></textarea></label><a class="btn main" id="m-open" target="_blank" rel="noopener">Open the page</a><button type="button" class="btn" id="m-copy">Copy the link</button><input id="m-link" aria-label="Link to the page" readonly hidden><p class="note" id="m-said" role="status"></p><p class="note">Anyone with the link can open the page. The name and note are inside the link and aren’t stored anywhere else.</p></div></aside></div></div></form>`, { pitch: true, nav: '' });

page('pitch.html', 'A plan to sell your home', `How ${A.first} would sell your home.`, (r) => `<div id="pitch">
<section class="hero film"><img id="p-poster" class="full" src="${r}img/places/downtown-palatine-air.webp" alt=""><iframe id="film" title="3D flyover of your home" allow="fullscreen"></iframe><p id="p-cap"></p><div class="in"><div class="sign"><p id="p-sub"></p><h1 id="p-title">Opening your page</h1><div class="by">${face(r)}<div><b>${esc(A.name)}</b><span>${esc(A.brokerage)}</span></div></div><div class="acts"><a class="btn sale" id="p-3d" href="${r}living-neighborhood.html">See it in 3D</a><button type="button" class="btn white" id="p-again" hidden>Play again</button><button type="button" class="btn line" id="p-print">Print</button></div></div></div></section>
${band(`<p id="p-note" class="said" hidden></p><div id="p-price" hidden><h2>What your home could sell for</h2><p class="range" id="p-range"></p><p id="p-why"></p></div><dl class="figs" id="p-facts"></dl>`)}
<div id="p-near" hidden>${band(`${head('Similar homes that sold near you')}<div class="near2"><div id="p-map"></div><div id="p-comps"></div></div><p class="note">Recorded sales from the Cook County Assessor. Records run a few months behind closings, and sales between family members may still be included.</p>`, 'tint')}</div>
<div id="p-years" hidden>${band(`${head('Which way prices are going')}<div class="cols" id="p-bars"></div><p id="p-trend"></p>`)}</div>
${band(`${head(`How ${A.first} will sell it`)}<ol class="steps">${C.pitch.map(([a, b]) => `<li><h2>${esc(a)}</h2><p>${fill(b)}</p></li>`).join('')}</ol>`, 'tint')}
${band(`<div class="split even"><div><h2>What you could keep</h2><p>Change the numbers to match yours. Nothing you type here leaves this page.</p><p class="range" id="k-out"></p><p class="note">Before taxes and prorations. The 7% is an example of total selling costs, not a quote.</p></div><form id="keep" class="box"><label for="k-price">Sale price, $<input id="k-price" inputmode="numeric" autocomplete="off"></label><label for="k-loan">Left on the mortgage, $<input id="k-loan" inputmode="numeric" autocomplete="off" value="0"></label><label for="k-cost">Selling costs, % of price<input id="k-cost" inputmode="decimal" autocomplete="off" value="7"></label><label for="k-fix">Repairs before listing, $<input id="k-fix" inputmode="numeric" autocomplete="off" value="0"></label></form></div>`, 'keep')}
${band(`<div class="split agent"><div>${face(r, 'huge')}</div><div><h2>Why ${esc(A.name)}</h2><p>${esc(S.bioShort)}</p><dl class="figs">${S.figures.map(([a, b]) => `<div><dt>${esc(b)}</dt><dd>${esc(a)}</dd></div>`).join('')}</dl></div></div><div class="quotes">${C.stories.filter((x) => /[Ss]eller|Repeat/.test(x[1])).slice(0, 2).map(quote).join('')}</div>`, 'tint')}
<div id="p-end">${askBand('Shall we talk about your home?', `Call or write to ${A.first}. No obligation.`, 'Selling my home', r)}</div></div>`, { pitch: true, plain: true, film: S.film, cls: 'pitch' });

// Old addresses keep working if this replaces the live site
const jump = (file, to) => writeFileSync(`${out}/${file}`, `<!DOCTYPE html><meta charset="utf-8">${noindex}<title>Moved</title><meta http-equiv="refresh" content="0;url=${to}"><a href="${to}">This page has moved</a>`);
jump('property-records.html', 'home-value.html');
writeFileSync(`${out}/community.html`, `<!DOCTYPE html><meta charset="utf-8">${noindex}<title>Moved</title><script>const id=new URLSearchParams(location.search).get('id')||'';location.replace(${JSON.stringify(Object.keys(C.towns))}.includes(id)?'towns/'+id+'.html':${JSON.stringify(order)}.includes(id)?'neighborhoods/'+id+'.html':'communities.html')</script><a href="communities.html">This page has moved</a>`);
writeFileSync(`${out}/404.html`, `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Page not found</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;background:${S.color};color:#fff;font:18px/1.5 Overpass,'Segoe UI',Arial,sans-serif"><h1 style="margin:0">No house at this address</h1><p style="margin:0">The page you followed isn’t here.</p><a id="h" style="color:#fff" href="./">Go to the home page</a><script>if(location.hostname.endsWith('github.io'))document.getElementById('h').href='/'+location.pathname.split('/')[1]+'/'</script>`);
writeFileSync(`${out}/.nojekyll`, '');
console.log(`${homes.length} homes, ${records.length} county records, ${arts.length} articles${photo ? '' : ', no photo yet'}`);
