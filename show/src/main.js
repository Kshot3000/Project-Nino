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
// the realtor's workspace is a page of its own, loaded only there
if ($('.desk')) import('./desk/desk.js');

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
// ---- Saved homes, kept in this browser only, and compared side by side
const saved = () => { try { return JSON.parse(localStorage.getItem('show-saved') ?? '[]').filter((id) => homes.some((h) => h.id === id)); } catch { return []; } };
const tray = $('.tray'), paintSaved = () => { const ids = saved(); $$('[data-save]').forEach((b) => { const on = ids.includes(b.dataset.save), w = $('span', b); b.setAttribute('aria-pressed', on); if (w) w.textContent = on ? 'Saved' : 'Save'; }); if (tray) { tray.hidden = !ids.length; $('b', tray).textContent = ids.length === 1 ? '1 home saved. Save another to compare.' : `${ids.length} homes saved`; $('[data-compare]', tray).hidden = ids.length < 2; } };
$$('[data-save]').forEach((b) => (b.onclick = () => { const id = b.dataset.save, ids = saved(); try { localStorage.setItem('show-saved', JSON.stringify(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])); } catch {} paintSaved(); })); paintSaved(); addEventListener('pageshow', paintSaved);
const versus = $('.versus');
if (versus) $('[data-compare]', tray).onclick = () => {
  const L = saved().map((id) => homes.find((h) => h.id === id)), month = (p) => { const m = 0.065 / 12; return (p * 0.8 * m) / (1 - (1 + m) ** -360); }, low = Math.min(...L.map((h) => h.price)), big = Math.max(...L.map((h) => h.sqft));
  const rows = [['Price', (h) => usd(h.price) + (h.price === low ? ' <em>lowest</em>' : '')], ['Each month', (h) => usd(month(h.price))], ['Size', (h) => `${h.sqft.toLocaleString('en-US')} sq ft${h.sqft === big ? ' <em>largest</em>' : ''}`], ['Price per sq ft', (h) => usd(h.price / h.sqft)], ['Beds', (h) => h.beds || 'Studio'], ['Baths', (h) => h.baths], ['In short', (h) => h.line]];
  $('.scroll', versus).innerHTML = `<table><thead><tr><td></td>${L.map((h) => `<th scope="col"><a href="homes/${h.id}.html"><img src="p/${h.photos[0]}-s.webp" alt="">${h.name}</a></th>`).join('')}</tr></thead><tbody>${rows.map(([k, f]) => `<tr><th scope="row">${k}</th>${L.map((h) => `<td>${f(h)}</td>`).join('')}</tr>`).join('')}</tbody></table>`; versus.showModal(); versus.scrollTop = 0;
};
const send = $('[data-send]'); if (send) send.onclick = async () => { const url = Object.keys(brand()).length ? shareLink(location.pathname) : location.href.split('#')[0], note = $('.facts .note'); try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: send.dataset.send, url }); else { await navigator.clipboard.writeText(url); note.textContent = 'Link copied. It opens this home, rooms and all.'; } } catch (e) { if (e.name !== 'AbortError') note.textContent = url; } };
// the photo you tap grows into the next page
$$('.home a').forEach((a) => a.addEventListener('click', () => { $$('.home img').forEach((i) => (i.style.viewTransitionName = '')); $('img', a).style.viewTransitionName = 'photo'; }));

// ---- A home's rooms
const seenAll = () => { try { return JSON.parse(sessionStorage.getItem('show-seen') ?? '{}'); } catch { return {}; } };
const rooms = $('.rooms');
if (rooms) {
  const h = homes.find((h) => h.id === rooms.dataset.home), told = $('.told', rooms), play = $('[data-tour]', rooms), hush = $('[data-hush]', rooms); let run = 0, quiet = false, cut = null;
  const R = createRooms(rooms, h.rooms, `${base}pano/`, (r) => { $('.where', rooms).textContent = r.name; const s = seenAll(); s[h.id] = [...new Set([...(s[h.id] ?? []), r.name])]; try { sessionStorage.setItem('show-seen', JSON.stringify(s)); } catch {} }, () => stop());
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), can = 'speechSynthesis' in window;
  // reads a line aloud and moves on when it's finished, or after the time it takes to read it
  const tell = async (t) => { told.hidden = false; told.textContent = t; const least = wait(1500 + t.length * 45); if (can && !quiet) { speechSynthesis.cancel(); const u = Object.assign(new SpeechSynthesisUtterance(t), { lang: 'en-US', rate: 0.98 }); await Promise.race([new Promise((ok) => { u.onend = u.onerror = ok; cut = ok; speechSynthesis.speak(u); }), wait(4000 + t.length * 110)]); } await least; };
  const stop = () => { if (!run) return; run = 0; R?.rest(); if (can) speechSynthesis.cancel(); told.hidden = true; hush.hidden = true; rooms.classList.remove('touring'); $('span', play).textContent = 'Show me around'; play.setAttribute('aria-pressed', false); };
  if (!R) $('.guide', rooms).hidden = true; else {
    play.onclick = async () => { if (run) return stop(); const me = (run = performance.now()); rooms.classList.add('touring'); $('span', play).textContent = 'Stop'; play.setAttribute('aria-pressed', true); hush.hidden = !can;
      while (run === me && !R.ready) await wait(100);
      for (const [room, yaw, pitch, say] of h.tour) { if (run !== me) return; while (run === me && R.at !== room) { if (!R.walking) R.goto(room); await wait(120); } if (run !== me) return; R.face(yaw, pitch); await wait(500); if (run !== me) return; await tell(say); }
      if (run === me) { await tell('That’s the tour. Look around for yourself, or ask for a visit below.'); if (run === me) stop(); } };
    hush.onclick = () => { quiet = !quiet; hush.setAttribute('aria-pressed', quiet); hush.textContent = quiet ? 'Sound on' : 'Sound off'; if (quiet) { speechSynthesis.cancel(); cut?.(); } }; addEventListener('pagehide', stop);
    new IntersectionObserver(([e]) => { if (!e.isIntersecting) stop(); }).observe(rooms);
  }
}
const pics = $('.pics'); if (pics) { const d = $('dialog.big'), im = $('img', d), all = $$('button', pics); let i = 0; const show = (n) => { i = (n + all.length) % all.length; const s = $('img', all[i]); im.src = s.dataset.full; im.alt = s.alt; $('p', d).textContent = `${s.alt}. ${i + 1} of ${all.length}`; }; all.forEach((b, n) => (b.onclick = () => { show(n); d.showModal(); })); $('[data-go="-1"]', d).onclick = () => show(i - 1); $('[data-go="1"]', d).onclick = () => show(i + 1); d.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); }); d.onclick = (e) => { if (e.target === d) d.close(); }; }
const pay = $('.pay'); if (pay) { const f = pay.elements, up = () => { const loan = +pay.dataset.price * (1 - f.down.value / 100), m = f.rate.value / 1200, n = 360, v = m ? (loan * m) / (1 - (1 + m) ** -n) : loan / n; $('output', pay).textContent = usd(v); $('.d', pay).textContent = `${f.down.value}%, ${usd((pay.dataset.price * f.down.value) / 100)}`; $('.r', pay).textContent = `${(+f.rate.value).toFixed(2)}%`; }; pay.oninput = () => { pay.dataset.tried = 1; up(); }; up(); }
// what the agent would get: the buyer's own words, and what they looked at only if they said so
const visit = $('.visit');
if (visit) visit.onsubmit = (e) => {
  e.preventDefault(); const f = visit.elements, box = $('.inbox', visit), h = homes.find((h) => h.id === rooms.dataset.home), seen = seenAll()[h.id] ?? [], others = saved().filter((id) => id !== h.id).map((id) => homes.find((h) => h.id === id).name);
  const rows = [['From', f.who.value.trim() || 'No name given'], ['Reach them at', f.how.value.trim()], ['When', f.when.value.trim() || 'Any time']];
  if (f.share.checked) { rows.push(['Opened', seen.join(', ') || 'No rooms yet']); if (others.length) rows.push(['Also saved', others.join(', ')]); if (pay?.dataset.tried) rows.push(['Tried', `${$('.d', pay).textContent.split(',')[0]} down, ${$('output', pay).textContent} a month`]); }
  box.textContent = ''; const el = (t, s, to = box) => { const x = document.createElement(t); x.textContent = s; to.append(x); return x; }; el('small', 'What the agent gets'); el('h3', `Visit request: ${h.name}`); const dl = el('dl', ''); for (const [k, v] of rows) { const d = el('div', '', dl); el('dt', k, d); el('dd', v, d); } if (!f.share.checked) el('p', 'They chose not to share what they looked at.'); el('p', 'This is a preview, so nothing was sent.');
  box.hidden = false; box.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest' });
};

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
