import './style.css';
import { brand, clean, guideData, link, save } from './brand.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)], D = document.body.dataset, root = D.root;
/** Text always goes in as text, never as markup. */
export const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v); e.append(...kids.filter((x) => x != null)); return e; };
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const month = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const params = new URLSearchParams(location.search), keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage can be off */ } } };

// ---- Header and menu
const top = $('.top'), burger = $('.burger'), sheet = $('#sheet'), menu = (on) => { document.body.classList.toggle('menu', on); sheet.classList.toggle('on', on); sheet.inert = !on; burger.setAttribute('aria-expanded', on); document.documentElement.style.overflow = on ? 'hidden' : ''; };
burger.addEventListener('click', () => menu(sheet.inert)); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.inert) { menu(false); burger.focus(); } });
const stages = $$('.stage'), bar = () => { const over = stages.find((s) => { const r = s.getBoundingClientRect(); return r.top <= 40 && r.bottom > 40; }) ?? ($('.opener')?.getBoundingClientRect().bottom > 40 ? $('.opener') : null); const deep = over?.closest('.story') && -over.closest('.story').getBoundingClientRect().top > innerHeight * 0.45; const gone = over?.matches('.night') && over.getBoundingClientRect().top < -60; top.classList.toggle('solid', !over || !!deep || gone || over.matches('.ready,.value,.asking')); top.classList.toggle('lite', !!over && (over.matches('.opener,.night') || over.hasAttribute('data-night') || over.matches('.house:not(.ready)'))); };
if (document.body.classList.contains('over')) { addEventListener('scroll', bar, { passive: true }); addEventListener('model:tone', bar); bar(); }

// ---- Contact
const ask = $('#ask'), hint = $('[data-done]', ask).textContent;
export const openAsk = (about = '', looked = []) => { const S = $('[data-share]', ask); S.hidden = !looked.length; $('input', S).checked = false; $('ul', S).replaceChildren(...looked.map((t) => h('li', {}, t))); const p = $('[data-about]', ask); p.hidden = !about; p.textContent = about ? `About: ${about}` : ''; p.dataset.about = about; $('[data-done]', ask).textContent = hint; $('select', ask).value = /worth/.test(about) ? 'What my home is worth' : /^(Sell|My home)/.test(about) ? 'Selling' : /home on|saved homes|^Home:/.test(about) ? 'A specific home' : /^(Buy|New homes)/.test(about) ? 'Buying' : about ? 'Something else' : 'Buying'; if (!ask.open) ask.showModal(); };
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (b) openAsk(b.dataset.ask); if (e.target.closest('[data-close]') || e.target === ask) ask.close(); });
$$('[data-contact]').forEach((f) => f.addEventListener('submit', async (e) => {
  e.preventDefault(); if (brand) { $('[data-done]', f).textContent = `This is a preview, so nothing is sent. On the real site this message reaches ${brand.first}.`; return; } const v = Object.fromEntries(new FormData(f)), about = $('[data-about]', f).dataset.about, how = e.submitter?.value ?? 'email', done = $('[data-done]', f);
  const { share, ...lead } = v, looked = share ? $$('[data-share] li', f).map((l) => `- ${l.textContent}`).join('\n') : '';
  const text = `Hi ${D.first},\n\n${v.msg || `I have a question about ${v.why.toLowerCase()}.`}\n${about ? `\nAbout: ${about}` : ''}\nTopic: ${v.why}\n${looked ? `\nWhat I looked at:\n${looked}\n` : ''}\n${v.name}\n${v.reach}`;
  if (D.leads) { try { const r = await fetch(D.leads, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...lead, looked, about, page: location.href }) }); if (r.ok) { done.textContent = `Sent. ${D.first} will get back to you.`; f.reset(); return; } } catch { /* fall through to the visitor's own app */ } }
  location.href = how === 'text' ? `sms:+1${D.tel}?&body=${encodeURIComponent(text)}` : `mailto:${D.email}?subject=${encodeURIComponent(about || v.why)}&body=${encodeURIComponent(text)}`;
  done.textContent = `Your ${how === 'text' ? 'messages' : 'email'} app should open with the message written. Send it from there. If nothing opened, write to ${D.email}.`;
}));

// ---- The site with another realtor's name on it
const made = $('[data-made]'), note = h('dialog', { class: 'small', 'aria-labelledby': 'made-h' }); if (brand && made) {
  made.hidden = false; made.textContent = 'Preview'; made.setAttribute('aria-label', `This is a preview made for ${brand.name}`); const said = h('p', { class: 'note', role: 'status' });
  note.append(h('div', { class: 'dtop' }, h('h2', { id: 'made-h' }, `Made for ${brand.first}`), h('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => note.close() }, '×')), h('p', {}, `This is a preview, not ${brand.name}’s real website. Homes are samples and forms send nothing.`), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn red', onclick: async () => { const url = link(brand); try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: document.title, url }); return; } await navigator.clipboard.writeText(url); said.textContent = brand.photo ? 'Link copied. The photo stays on this device, so it isn’t in the link.' : 'Link copied.'; } catch (e) { if (e.name !== 'AbortError') said.textContent = url; } } }, 'Share this preview'), h('a', { class: 'btn', href: `${root}your-name.html` }, 'Change it'), h('button', { type: 'button', class: 'btn', onclick: () => { save(null); location.href = `${root}index.html`; } }, 'Back to the original')), said); document.body.append(note); made.addEventListener('click', () => note.showModal());
}
const B = $('[data-brand]'); if (B) {
  const small = (file) => new Promise((ok) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { const c = document.createElement('canvas'), s = Math.min(i.width, i.height); c.width = c.height = 400; c.getContext('2d').drawImage(i, (i.width - s) / 2, Math.max(0, (i.height - s) * 0.2), s, s, 0, 0, 400, 400); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.85)); }; i.onerror = () => ok(''); i.src = u; });
  if (brand) { for (const k of ['name', 'brokerage', 'phone']) B.elements[k].value = brand[k]; const same = $$('[name=color]', B).find((r) => r.value === brand.color); if (same) same.checked = true; else if (brand.color) { $$('[name=color]', B).forEach((r) => { r.checked = false; }); B.elements.other.value = brand.color; } $('[data-unbrand]').hidden = false; }
  B.elements.other.addEventListener('input', () => $$('[name=color]', B).forEach((r) => { r.checked = false; })); $('[data-unbrand]').addEventListener('click', () => { save(null); location.href = `${root}index.html`; });
  B.addEventListener('submit', async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(B)), file = B.elements.photo.files[0], b = clean({ ...v, color: v.color ?? v.other, photo: file ? await small(file) : brand?.photo }); if (!b) { $('[data-brand-note]').textContent = 'Type your name first.'; return; } if (!save(b)) { $('[data-brand-note]').textContent = 'This browser won’t keep the preview. Turn off private browsing and try again.'; return; } try { sessionStorage.removeItem('dived'); } catch { /* fine */ } location.href = `${root}index.html`; });
}

// ---- The walkable explorer
addEventListener('message', (e) => { if (e.origin !== location.origin || e.data?.type !== 'nino:contact') return; const m = e.data.home, seen = (Array.isArray(e.data.activity) ? e.data.activity : []).slice(0, 12).map((t) => String(t).slice(0, 200)); openAsk(m ? `${m.index == null ? 'Home: ' : 'The sample home on '}${m.street}${m.price ? `, ${money(m.price)}` : ''}` : '', seen); });
const world = $('#world'); if (world) { const q = new URLSearchParams(); for (const k of ['home', 'find', 'q']) if (params.has(k)) q.set(k, params.get(k)); world.src = world.dataset.src + (q.size ? `?${q}` : '') + location.hash; addEventListener('hashchange', () => { world.contentWindow.location.hash = location.hash; }); }

// ---- Saved homes stay in this browser
let saved = new Set(); try { saved = new Set(JSON.parse(keep.get('saved-homes') ?? '[]')); } catch { /* start fresh */ }
const paint = () => $$('[data-save]').forEach((b) => { const on = saved.has(b.dataset.save); b.setAttribute('aria-pressed', on); if ('text' in b.dataset) b.textContent = on ? 'Saved' : 'Save'; });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-save]'); if (!b) return; const id = b.dataset.save; saved.has(id) ? saved.delete(id) : saved.add(id); keep.set('saved-homes', JSON.stringify([...saved])); paint(); filter(); });
// The card's picture grows into the next page's opening
document.addEventListener('click', (e) => { const a = e.target.closest('.home a'); if (a) $('.pic', a).style.viewTransitionName = `h-${a.closest('.home').dataset.id}`; }, true);
addEventListener('pageshow', (e) => { if (e.persisted) $$('.pic').forEach((p) => { p.style.viewTransitionName = ''; }); });

// ---- Home filters. A search in plain words can ask for more than the form holds, and shows those wishes as chips.
const extra = Object.fromEntries(['min', 'baths', 'sqft', 'near', 'type'].filter((k) => params.get(k)).map((k) => [k, params.get(k)])); let list72; export const homes = () => (list72 ??= fetch(`${root}data/homes.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { list72 = undefined; throw e; }));
const F = $('#filters'), cards = F ? $$('#results .home') : [];
let room = 12, asking = '';
function filter() {
  if (!F) return; const hood = $('#f-hood').value, max = +$('#f-max').value || Infinity, beds = +$('#f-beds').value, only = $('#f-saved').checked, sort = $('#f-sort').value, key = sort.replace('-', ''), dir = sort[0] === '-' ? -1 : 1; let n = 0; const now = [hood, max, beds, only, sort, JSON.stringify(extra)].join(); if (now !== asking) { asking = now; room = 12; }
  for (const c of [...cards].sort((a, b) => dir * (a.dataset[key] - b.dataset[key]))) { const d = c.dataset, on = (!hood || d.hood === hood) && (!extra.where || d.town === extra.where) && +d.price >= +(extra.min ?? 0) && +d.baths >= +(extra.baths ?? 0) && +d.sqft >= +(extra.sqft ?? 0) && (extra.near !== 'train' || (+d.train && +d.train < 1207)) && (!extra.type || extra.type === 'House') && +d.price <= max && +d.beds >= beds && (!only || saved.has(d.id)); n += on; c.hidden = !on || n > room; $('#results').append(c); }
  $('#count').textContent = `${n} ${n === 1 ? 'home' : 'homes'}`; $('#none').hidden = n > 0; $('#none').textContent = only && !saved.size ? 'You haven’t saved any homes yet. Use the heart on a home to keep it here.' : 'No homes match. Try a higher price or another neighborhood.'; $('#send-saved').hidden = !saved.size; const m = $('#more'); m.hidden = n <= room; m.textContent = `Show ${Math.min(12, n - room)} more`;
}
if (F) { F.addEventListener('input', () => (document.startViewTransition && !still && cards.length < 30 ? document.startViewTransition(filter) : filter())); F.addEventListener('submit', (e) => e.preventDefault()); $('#send-saved').addEventListener('click', () => openAsk(`My saved homes: ${cards.filter((c) => saved.has(c.dataset.id)).map((c) => `${$('.soft', c).textContent} (${$('b', c).textContent})`).join('; ')}`)); }
if (F) for (const [k, id] of [['where', '#f-hood'], ['max', '#f-max'], ['beds', '#f-beds']]) if (params.has(k)) { const e = $(id), v = params.get(k), o = [...e.options]; const hit = k === 'max' ? o.filter((x) => +x.value && +x.value >= +v)[0] : o.find((x) => x.value === v); if (hit) e.value = hit.value; else if (k === 'where') extra.where = v; }
const wishes = async () => {
  const box = $('#asked'), keys = Object.keys(extra); box.hidden = !keys.length; if (!keys.length) return; const [{ places }, { parts }] = await Promise.all([homes(), import('./ask.js')]);
  box.replaceChildren(...parts(extra, places).map(([k, words]) => h('button', { type: 'button', 'aria-label': `Remove: ${words}`, onclick: () => { delete extra[k]; void wishes(); filter(); } }, words, h('span', { 'aria-hidden': 'true' }, '×')))); box.hidden = !box.children.length;
};
if (F) $('#more').addEventListener('click', () => { const at = room; room += 12; filter(); [...$$('#results .home:not([hidden])')][at]?.querySelector('a').focus({ preventScroll: true }); });
if (F) wishes().catch(() => {});
paint(); filter();

// ---- Numbers
const count = (el, to, from = 0, ms = 1100) => { if (still) { el.textContent = money(to); return; } const t0 = performance.now(), go = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 4; el.textContent = money(from + (to - from) * e); if (k < 1) el.raf = requestAnimationFrame(go); }; cancelAnimationFrame(el.raf); el.raf = requestAnimationFrame(go); };
const eyes = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { eyes.unobserve(e.target); count(e.target, +e.target.dataset.count, +e.target.dataset.count * 0.6); } }), { threshold: 0.6 }); $$('[data-count]').forEach((e) => eyes.observe(e));
const P = $('[data-pay]'); if (P) { let was = 0; const run = () => { const price = +P.dataset.pay, down = +$('#pay-down').value, i = (+$('#pay-rate').value || 0) / 1200, loan = price * (1 - down / 100), n = 360, pi = i ? (loan * i) / (1 - (1 + i) ** -n) : loan / n, all = pi + (price * (+$('#pay-tax').value || 0)) / 1200 + (+$('#pay-fee').value || 0); $('[data-v=down]').textContent = `${down}%, ${money((price * down) / 100)}`; count($('#pay-total'), all, was, 350); was = all; }; P.addEventListener('input', run); P.addEventListener('submit', (e) => e.preventDefault()); run(); }

// ---- Address search
let book; export const records = () => (book ??= fetch(`${root}data/records.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { book = undefined; throw e; }));
const ABBR = { n: 'north', s: 'south', e: 'east', w: 'west', st: 'street', dr: 'drive', ln: 'lane', ct: 'court', rd: 'road', ave: 'avenue', av: 'avenue', pl: 'place', cir: 'circle', blvd: 'boulevard', pkwy: 'parkway', ter: 'terrace' };
const words = (s) => s.toLowerCase().replace(/[.,]/g, ' ').replace(/\b(palatine|rolling meadows|arlington heights|mount prospect),? *(il|illinois)?( \d{5})?$/, (m, t, i, z, at) => (at > 0 ? '' : m)).split(/\s+/).filter(Boolean).map((w) => ABBR[w] ?? w);
const L = $('[data-lookup]');
if (L) {
  const q = $('#q'), hits = $('#hits'), only = 'only' in L.dataset; let list = [], at = -1, turn = 0;
  const close = () => { hits.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); at = -1; };
  const go = (m) => { close(); if (m.ask) { openAsk(); return; } if (m.found && !dispatchEvent(new CustomEvent('homes:ask', { cancelable: true, detail: m }))) { q.blur(); return; } if (m.href) { location.href = root + m.href; return; } q.value = m.rec[0]; q.blur(); if (only) { history.replaceState(null, '', `?address=${encodeURIComponent(m.rec[0])}`); dispatchEvent(new CustomEvent('home:found', { detail: m.rec })); } else location.href = `${root}home-value.html?address=${encodeURIComponent(m.rec[0])}`; };
  const find = async () => {
    const w = words(q.value), mine = ++turn; if (!w.length || w.join('').length < 2) { list = []; close(); return; }
    let d; try { d = await records(); } catch { if (mine === turn) { list = []; hits.replaceChildren(h('li', {}, 'The search didn’t load. Check your connection and try again.')); hits.hidden = false; } return; } if (mine !== turn) return;
    const said = only ? [] : await import('./ask.js').then((m) => m.answer(q.value)).catch(() => []); if (mine !== turn) return;
    const ok = (s) => { const t = s.toLowerCase().split(' '); return w.every((x) => (/^\d+$/.test(x) ? t[0].startsWith(x) : t.some((y) => y.startsWith(x)))); };
    const places = only ? [] : [...d.towns.filter((t) => ok(t[1])).map((t) => ({ text: t[1], sub: 'Town guide', href: `towns/${t[0]}.html` })), ...d.hoods.filter((x) => ok(x[1])).map((x) => ({ text: x[1], sub: 'Neighborhood', href: `neighborhoods/${x[0]}.html` }))];
    list = [...said, ...places, ...d.homes.filter((r) => ok(r[0])).slice(0, 8).map((r) => ({ text: r[0], sub: `${d.hoods[r[1]][1]}${r[9][0] ? `, sold ${month(r[9][0][0])}` : ''}`, rec: r }))].slice(0, 8); at = -1;
    hits.replaceChildren(...(list.length ? list.map((m, i) => h('li', { role: 'option', id: `hit-${i}`, 'aria-selected': 'false', onpointerdown: (e) => e.preventDefault(), onclick: () => go(m) }, m.text, h('small', {}, m.sub))) : [h('li', {}, only ? 'Nothing found. We cover streets in eight neighborhoods so far.' : 'Nothing found. Try “3 bedrooms under $450K”, or a street in one of our eight neighborhoods.')])); hits.hidden = false; q.setAttribute('aria-expanded', 'true');
  };
  q.addEventListener('focus', () => { records().catch(() => {}); if (!only) { homes().catch(() => {}); import('./ask.js').catch(() => {}); } }, { once: true }); q.addEventListener('input', find); q.addEventListener('blur', close);
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : list.length - (at < 0 ? 0 : 1))) % list.length; [...hits.children].forEach((c, i) => c.setAttribute('aria-selected', String(i === at))); q.setAttribute('aria-activedescendant', `hit-${at}`); hits.children[at].scrollIntoView({ block: 'nearest' }); } });
  L.addEventListener('submit', async (e) => { e.preventDefault(); const pick = at; await find(); if (list.length) go(list[Math.max(0, pick)]); });
  $$('[data-try]').forEach((b) => b.addEventListener('click', async () => { q.value = b.textContent; await find(); if (list.length) go(list[0]); }));
  if (only && params.get('address')) { q.value = params.get('address'); records().then((d) => { const r = d.homes.find((x) => x[0] === q.value); if (r) window.homeFound = r; if (r) dispatchEvent(new CustomEvent('home:found', { detail: r })); else void find(); }).catch(() => {}); }
}

/** What similar homes near this one sold for in the last three years on record. */
export async function report(r) {
  const d = await records(), [street, k, year, sf, beds, baths, style, x, z, sales] = r, [hid, hood] = d.hoods[k];
  const newest = d.homes.filter((o) => o[1] === k && o[9][0]).map((o) => o[9][0][0]).sort().at(-1) ?? '', since = `${+newest.slice(0, 4) - 3}${newest.slice(4)}`;
  const near = d.homes.filter((o) => o !== r && o[1] === k && o[9][0]?.[0] > since && o[3] && (!sf || Math.abs(o[3] - sf) / sf < 0.25)).map((o) => ({ o, far: Math.hypot(o[7] - x, o[8] - z) })).sort((a, b) => a.far - b.far).slice(0, 6), prices = near.map((n) => n.o[9][0][1]);
  const see = (a) => `${root}living-neighborhood.html?find=${encodeURIComponent(a)}#${hid}`, table = (heads, rows) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...heads.map((t, i) => h('th', i === heads.length - 1 ? { class: 'num' } : {}, t)))), h('tbody', {}, ...rows.map((c) => h('tr', {}, ...c.map((t, i) => h('td', i === c.length - 1 ? { class: 'num' } : {}, t)))))));
  const fig = (v, t) => (v ? h('div', {}, h('dt', {}, t), h('dd', {}, String(v))) : null);
  $('#report').replaceChildren(h('section', { class: 'band' }, h('div', { class: 'in report' }, h('h2', {}, street), h('dl', { class: 'figs' }, fig(year, 'built'), fig(sf && sf.toLocaleString('en-US'), 'square feet'), fig(beds, 'bedrooms'), fig(baths, 'bathrooms'), fig(style, 'style')),
    h('div', { class: 'cmp' }, h('div', {}, h('h2', {}, 'Similar homes nearby sold for'), ...(prices.length > 2 ? [h('p', { class: 'range' }, `${money(Math.min(...prices))} to ${money(Math.max(...prices))}`), h('p', {}, `The ${near.length} closest homes in ${hood}${sf ? ' within 25% of this size' : ''} that sold in the three years to ${month(newest)}. This is what neighbors got, not an estimate for this house.`), table(['Address', 'Size', 'Sold', 'Price'], near.map(({ o }) => [h('a', { href: see(o[0]) }, o[0]), o[3].toLocaleString('en-US'), month(o[9][0][0]), money(o[9][0][1])]))] : [h('p', {}, 'Too few similar homes have sold nearby in the last three years to give a fair range.')])),
      h('div', {}, h('h2', {}, 'This home’s own sales'), sales.length ? table(['Sold', 'Price'], sales.map(([t, p]) => [month(t), money(p)])) : h('p', {}, 'The county shows no recorded sale for this address.'), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn red', 'data-ask': `What my home is worth: ${street}, ${hood}` }, `Ask ${D.first} about this home`), h('a', { class: 'btn', href: see(street) }, 'Stand in front of it')), h('p', { class: 'note' }, 'From Cook County Assessor records. They can be months behind or incomplete, and sales between family members may be included.'))))));
  return { hid, near: prices.length > 2 ? near.map((n) => n.o) : [] };
}

// ---- The model loads after the words
const build = () => import('./scenes.js').then((m) => m.start()).catch((e) => console.warn('The 3D model could not start.', e));
// Pages with only the evening scene at the bottom fetch it when the visitor gets close
if (stages.length && stages.every((s) => s.matches('.night'))) { const near = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { near.disconnect(); build(); } }, { rootMargin: '1500px 0px' }); stages.forEach((s) => near.observe(s)); } else if (stages.length) build();
// The voice guide is made in ../site and brings its own button and panel
if (D.voice) void (async () => { const css = getComputedStyle(document.documentElement), here = new URL(root || './', location.href).href; window.ninoGuide = { base: here, color: css.getPropertyValue('--blue').trim(), accent: css.getPropertyValue('--red').trim(), font: 'Hanken, "Segoe UI", Arial, sans-serif', contact: openAsk, ...(brand ? await guideData(new URL('..', new URL(D.voice, here))).catch(() => ({})) : {}) }; const s = document.createElement('script'); s.type = 'module'; s.src = new URL(D.voice, here).href; s.onerror = () => s.remove(); document.head.append(s); })();
