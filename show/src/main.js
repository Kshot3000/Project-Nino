import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/hanken-grotesk';
import './style.css';
import { calm, createRooms, fit, painter } from './pano.js';
import { brand, paint, setBrand, shareLink } from './brand.js';
import homes from '../homes.json';
import cities from '../cities.json';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], base = document.body.dataset.base, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => x * x * (3 - 2 * x), mix = (a, b, t) => a + (b - a) * t;
const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');
paint();

// ---- The first screen: a framed room you scroll into, then walk through
const walkin = $('.walkin');
if (walkin) {
  const cv = $('canvas', walkin), stage = $('.stage', walkin), P = painter(cv, `${base}pano/`), says = $$('.says p', walkin);
  // each stop: where you stand, where you look as you arrive and as you leave
  const stops = [{ pano: 'lythwood_terrace', a: [0.5, 0, 66], b: [0.525, -1.5, 26] }, { pano: 'lythwood_lounge', a: [0.74, -4, 84], b: [0.402, -4, 40] }, { pano: 'lythwood_room', a: [0.56, -6, 88], b: [0.82, -8, 72] }], cut = [0.2, 0.44, 0.76, 1.001], soft = 0.05;
  if (P) {
    let now = 0, on = true, raf = 0, last = -1; const goal = () => { const r = walkin.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight), 0, 1); };
    const cam = (i, p) => { const s = stops[i], t = clamp((p - (i ? cut[i] - soft : 0)) / (cut[i + 1] - (i ? cut[i] - soft : 0)), 0, 1), e = i === 0 ? t * t : ease(t); return { pano: s.pano, yaw: mix(s.a[0], s.b[0], i === 0 ? ease(clamp(t * 1.5, 0, 1)) : e), pitch: mix(s.a[1], s.b[1], e), fov: fit(mix(s.a[2], s.b[2], i === 1 ? ease(clamp((t - 0.45) / 0.55, 0, 1)) : e), cv) }; };
    const draw = () => {
      raf = 0; const g = calm.matches ? 0 : goal(); now = calm.matches || last < 0 ? g : Math.abs(g - now) < 0.0004 ? g : mix(now, g, 0.14); const fresh = P.fresh(); if (now === last && !fresh) return on && now !== g && ask(); last = now;
      const o = ease(clamp(now / 0.17, 0, 1)), wide = innerWidth > 860, f = wide ? [12, 3.5, 7, 47] : [54, 5, 4, 5]; stage.style.setProperty('--clip', `inset(${f[0] * (1 - o)}% ${f[1] * (1 - o)}% ${f[2] * (1 - o)}% ${f[3] * (1 - o)}% round ${28 * (1 - o)}px)`); stage.dataset.open = o > 0.9 ? 'yes' : 'no';
      const mid = [0.5 + ((f[3] - f[1]) / 200) * (1 - o), 0.5 - ((f[0] - f[2]) / 200) * (1 - o)]; let i = now < cut[1] ? 0 : now < cut[2] ? 1 : 2; const next = i < 2 ? clamp((now - (cut[i + 1] - soft)) / soft, 0, 1) : 0, room = next > 0.5 ? i + 1 : i;
      says.forEach((e, n) => e.classList.toggle('on', o > 0.9 && n === room)); for (let n = 0; n < 3; n++) if (now > cut[n] - 0.25 || n === 0) P.load(stops[n].pano).catch(() => {}); if (!P.has(stops[i].pano)) i = Math.max(0, stops.findLastIndex((s, n) => n <= i && P.has(s.pano)));
      if (P.has(stops[i].pano)) { P.draw(cam(i, now), next > 0 && P.has(stops[i + 1]?.pano) ? cam(i + 1, now) : null, ease(next), mid); stage.classList.add('live'); } if (on) ask();
    };
    const ask = () => { if (!raf && on) raf = requestAnimationFrame(draw); }; new IntersectionObserver(([e]) => { on = e.isIntersecting; ask(); }).observe(walkin); addEventListener('scroll', ask, { passive: true }); new ResizeObserver(() => { P.size(1.5); last = -1; ask(); }).observe(cv);
    P.load(stops[0].pano).then(() => { last = -1; ask(); }); setTimeout(() => stops.slice(1).forEach((s) => P.load(s.pano).then(ask).catch(() => {})), 2500);
  }
}

// ---- Street walks
const streets = $('.streets');
if (streets) {
  const box = $('.globe', streets), list = $$('[data-city]', streets), full = 'full' in streets.dataset; let W = null, wanted = new URLSearchParams(location.search).get('city') ?? (full ? location.hash.slice(1) : '');
  const boot = async () => { if (W) return W; const { createWalk } = await import('./walk.js'); W = createWalk(box, { base, cities, full, start: wanted, onplace: (id) => { list.forEach((b) => { const me = b.dataset.city === id; b.setAttribute('aria-pressed', me); if (me) b.parentElement.scrollTo({ left: b.offsetLeft - 24, behavior: calm.matches ? 'auto' : 'smooth' }); }); $$('[data-credit]', streets).forEach((c) => (c.hidden = !!id && c.dataset.credit !== id)); if (full) history.replaceState(null, '', id ? `#${id}` : location.pathname); } }); if (!W) box.classList.add('none'); window.__walk = W; return W; };
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); boot(); } }, { rootMargin: '500px' }).observe(box);
  list.forEach((b) => (b.onclick = async () => { const w = await boot(); w?.visit(b.dataset.city); if (box.getBoundingClientRect().top < 0 || box.getBoundingClientRect().bottom > innerHeight + 40) box.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); }));
}

// ---- Search in plain words, typed or spoken
const find = $('.find');
if (find) {
  const grid = $('.homes'), cards = $$('.home', grid), say = $('.answer', find), q = $('input', find);
  const run = async (loud) => {
    const { search } = await import('./search.js'), r = q.value.trim() ? search(q.value, homes) : { homes, say: '' }, ids = r.homes.map((h) => h.id);
    const put = () => { for (const c of cards) c.hidden = !ids.includes(c.id); ids.forEach((id) => grid.append(document.getElementById(id))); say.textContent = r.say; };
    if (document.startViewTransition && !calm.matches) { cards.forEach((c) => (c.style.viewTransitionName = `h-${c.id}`)); const t = document.startViewTransition(put); t.finished.finally(() => cards.forEach((c) => (c.style.viewTransitionName = ''))); } else put();
    if (loud && window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(r.say.replace(/(\d)\+/g, '$1 or more').replace(/sq ft/g, 'square feet')), { lang: 'en-US' })); }
  };
  $('form', find).onsubmit = (e) => { e.preventDefault(); q.blur(); run(); }; q.addEventListener('search', () => run()); $$('[data-try]', find).forEach((b) => (b.onclick = () => { q.value = b.textContent; run(); }));
  const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition, mic = $('.mic', find);
  if (SR) { mic.hidden = false; let R = null; mic.onclick = () => { if (R) return R.stop(); R = new SR(); R.lang = 'en-US'; R.interimResults = true; mic.classList.add('on'); say.textContent = 'Listening. Say what you want in a home.'; R.onresult = (e) => { const r = e.results[e.results.length - 1]; q.value = r[0].transcript; if (r.isFinal) run(true); }; R.onerror = (e) => { say.textContent = e.error === 'not-allowed' ? 'The microphone is turned off for this page. You can type instead.' : 'I didn’t catch that. Try once more, or type it.'; }; R.onend = () => { R = null; mic.classList.remove('on'); }; R.start(); }; }
}
// the photo you tap grows into the next page
$$('.home a').forEach((a) => a.addEventListener('click', () => { $$('.home img').forEach((i) => (i.style.viewTransitionName = '')); $('img', a).style.viewTransitionName = 'photo'; }));

// ---- A home's rooms
const rooms = $('.rooms'); if (rooms) { const h = homes.find((h) => h.id === rooms.dataset.home); createRooms(rooms, h.rooms, `${base}pano/`, (r) => { $('.where', rooms).textContent = r.name; }); }
const pics = $('.pics'); if (pics) { const d = $('dialog.big'), im = $('img', d), all = $$('button', pics); let i = 0; const show = (n) => { i = (n + all.length) % all.length; const s = $('img', all[i]); im.src = s.dataset.full; im.alt = s.alt; $('p', d).textContent = `${s.alt}. ${i + 1} of ${all.length}`; }; all.forEach((b, n) => (b.onclick = () => { show(n); d.showModal(); })); $('[data-go="-1"]', d).onclick = () => show(i - 1); $('[data-go="1"]', d).onclick = () => show(i + 1); d.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); }); d.onclick = (e) => { if (e.target === d) d.close(); }; }
const pay = $('.pay'); if (pay) { const f = pay.elements, up = () => { const loan = +pay.dataset.price * (1 - f.down.value / 100), m = f.rate.value / 1200, n = 360, v = m ? (loan * m) / (1 - (1 + m) ** -n) : loan / n; $('output', pay).textContent = usd(v); $('.d', pay).textContent = `${f.down.value}%, ${usd((pay.dataset.price * f.down.value) / 100)}`; $('.r', pay).textContent = `${(+f.rate.value).toFixed(2)}%`; }; pay.oninput = up; up(); }
$$('form[data-demo]').forEach((f) => (f.onsubmit = (e) => { e.preventDefault(); const p = $('.done', f); p.textContent = f.dataset.demo; p.hidden = false; }));

// ---- Your name on it
const yours = $('.yours form');
if (yours) { const f = yours.elements, b = brand(); for (const k of ['name', 'firm', 'phone']) f[k].value = b[k] ?? ''; f.color.value = b.color ?? '#1f4b3a'; let picked = !!b.color; f.color.oninput = () => (picked = true); const now = () => setBrand({ name: f.name.value, firm: f.firm.value, phone: f.phone.value, color: picked ? f.color.value : null }); yours.oninput = now; $$('[data-color]', yours).forEach((s) => (s.onclick = () => { f.color.value = s.dataset.color; picked = true; now(); })); yours.onsubmit = (e) => e.preventDefault();
  const note = $('.note', yours); $('[data-share]', yours).onclick = async () => { const url = shareLink('index.html'); try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: document.title, url }); else { await navigator.clipboard.writeText(url); note.textContent = 'Link copied. Whoever opens it sees the site with this name and color.'; } } catch (e) { if (e.name !== 'AbortError') note.textContent = url; } }; $('[data-clear]', yours).onclick = () => { yours.reset(); picked = false; f.color.value = '#1f4b3a'; setBrand({}); note.textContent = 'Back to how it was.'; }; }

// ---- The seller presentation
const pitch = $('.pitch');
if (pitch) {
  const f = pitch.elements, day = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; }, D = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), num = (e) => +String(e.value).replace(/[^\d.]/g, '') || 0; const q = new URLSearchParams(location.hash.slice(1));
  for (const k of ['address', 'low', 'high', 'fee', 'costs', 'owed']) if (q.get(k)) f[k].value = q.get(k); f.start.value = /^\d{4}-\d\d-\d\d$/.test(q.get('start') ?? '') ? q.get('start') : (() => { const x = day(new Date(), 14); return new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); })();
  if (q.get('view')) document.body.classList.add('sent');
  const set = (k, t) => $$(`[data-p=${k}]`).forEach((e) => (e.textContent = t));
  const go = () => { const a = f.address.value.trim(), lo = Math.min(num(f.low), num(f.high)), hi = Math.max(num(f.low), num(f.high)), keep = (p) => p * (1 - (num(f.fee) + num(f.costs)) / 100) - num(f.owed), s = new Date(`${f.start.value || new Date().toISOString().slice(0, 10)}T12:00`); set('address', a || 'your home'); set('title', a ? `Let’s sell ${a}.` : 'Let’s sell your home.'); set('low', usd(lo)); set('high', usd(hi)); set('klow', usd(keep(lo))); set('khigh', usd(keep(hi))); set('off', `${num(f.fee) + num(f.costs)}% in fees and costs${num(f.owed) ? ` and ${usd(num(f.owed))} still owed` : ''}`); const sat = ((6 - s.getDay() + 7) % 7) || 7; [-14, -7, 0, sat, sat + 2].forEach((n, i) => set(`d${i}`, D(day(s, n)))); };
  pitch.oninput = go; go(); pitch.onsubmit = (e) => { e.preventDefault(); go(); $('.sheet').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); };
  $('[data-print]').onclick = () => print(); $('[data-link]').onclick = async () => { const p = new URLSearchParams({ view: 1 }); for (const k of ['address', 'low', 'high', 'fee', 'costs', 'owed', 'start']) if (f[k].value) p.set(k, f[k].value); const u = `${location.href.split('#')[0]}#${p}${Object.keys(brand()).length ? `&${shareLink('present.html').split('#')[1]}` : ''}`, n = $('.linknote'); try { await navigator.clipboard.writeText(u); n.textContent = 'Link copied. The address and numbers are in the link only, saved nowhere else.'; } catch { n.textContent = u; } };
  createRooms($('.peek'), homes[0].rooms, `${base}pano/`, (r) => ($('.peek .where').textContent = r.name));
}
