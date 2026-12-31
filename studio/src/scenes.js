// Connects the scale model to the page: the scrolling story, homes, neighborhoods, address lookup and the night view.
import { Vector3 } from 'three';
import { h, money, month, report, still } from './main.js';
import { Dive } from './dive.js';
import { dollhouse } from './dollhouse.js';
import { twoFloors } from './mesh.js';
import { Model, ease } from './model.js';
import { clamp, clock, mix, smooth, sun } from './sky.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)], root = document.body.dataset.root, phone = () => innerWidth <= 800;
const short = (n) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`), middle = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
let model, now = null;
/** The hour when the sun falls on the front of a house turned by r. */
const litAt = (r) => { let best = [0.12, 12.5]; for (let t = 8.5; t <= 17.5; t += 0.5) { const s = sun(t), v = s.x * Math.sin(r) + s.z * Math.cos(r); if (v > best[0]) best = [v, t]; } return best[1]; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Where the model sits beside or above the words. */
const frame = (v) => (phone() ? { ...v, ox: 0, oy: v.oyp ?? 0.17, dist: v.dist * (v.far ?? 1.4) } : { ...v, ox: v.ox ?? 0.19, oy: v.oy ?? 0 });
const VIEW = ['x', 'y', 'z', 'dist', 'yaw', 'pitch', 'ox', 'oy'], only = (v) => Object.fromEntries(VIEW.map((k) => [k, v[k] ?? 0]));
const whole = () => frame({ x: 0, y: 0, z: 0, dist: 2650, yaw: 0.62, pitch: 0.56, ox: 0.23, oy: 0.02, far: 1.38, oyp: 0.235 });

function tags(host, d, kind) {
  const layer = $('.labels', host), list = [];
  if (kind === 'sale') d.sale.forEach((s) => { const b = d.b[s.b], el = h('div', { class: 'tag' }, h('a', { href: `${root}homes/${s.id}.html`, 'aria-label': `Sample home on ${s.street}, ${money(s.price)}` }, short(s.price))); layer.append(el); list.push(model.label(el, b[1], b[4] + 1, b[2], 5)); });
  if (kind === 'sold') d.sold.forEach((s, i) => { const b = d.b[s[0]], el = h('div', { class: 'tag sold' }, h('span', {}, `${short(s[1])}, ${month(s[2])}`)); layer.append(el); const l = model.label(el, b[1], b[4], b[2], s[1] / 1e6); l.i = i; list.push(l); });
  return list;
}
const show = (list, on) => { for (const l of list) l.show = on; };
const rooms = (host, house) => { const layer = $('.labels', host), list = []; house.plan.floors.forEach((f, n) => f.rooms.forEach(([name, a, b, c, d]) => { if (name === 'Closet') return; const el = h('div', { class: 'tag room' }, h('span', {}, name)); layer.append(el); const l = model.label(el, 0, 0, 0, (c - a) * (d - b) / 10); l.at = [n, (a + c) / 2, (b + d) / 2]; l.show = false; list.push(l); })); return list; };
const moveRooms = (list, house) => { house.group.updateMatrixWorld(true); for (const l of list) l.p.copy(house.floors[l.at[0]].localToWorld(new Vector3(l.at[1], 0.6, l.at[2]))); };
function sunbar(host, get, set) { const i = $('[data-sun]', host), o = $('[data-clock]', host); if (!i) return () => {}; const paint = (v) => { i.value = v; o.textContent = clock(v); i.setAttribute('aria-valuetext', clock(v)); }; i.addEventListener('input', () => { o.textContent = clock(+i.value); set(+i.value); }); return paint; }

// ---- Home page: one flight that follows the scroll
function story(box) {
  const host = $('.stage', box), says = $$('[data-step]', box), scene = { host, box }; let s = 0, goal = 0, busy = true, ready = false, sale = [], sold = [], room = [], keys = [], manual = null, step = 0, drift = 0, home = +box.dataset.feature, lean = [0, 0], id = box.dataset.place, front = null, asked = null, tour = 0;
  const clockTo = sunbar(host, null, (v) => { manual = { v, s: goal }; });
  const plan = (d) => {
    const c = d.sale.reduce((a, q) => [a[0] + d.b[q.b][1] / d.sale.length, a[1] + d.b[q.b][2] / d.sale.length], [0, 0]);
    let best = [1e9, 0, 0]; for (const q of d.sold) { const b = d.b[q[0]], near = d.sold.map((o) => d.b[o[0]]).map((o) => [Math.hypot(o[1] - b[1], o[2] - b[2]), o]).sort((x, y) => x[0] - y[0]).slice(0, 6), score = near.reduce((t, n) => t + n[0], 0) + Math.hypot(b[1], b[2]) * 0.4; if (score < best[0]) best = [score, near.reduce((t, n) => t + n[1][1], 0) / near.length, near.reduce((t, n) => t + n[1][2], 0) / near.length]; }
    const f = d.b[d.sale[home].b], two = twoFloors(f[5], f[4], f[8]);
    keys = [front ?? { ...whole(), hour: 8.4 }, { ...frame({ x: c[0], y: 0, z: c[1], dist: 1050, yaw: 1.15, pitch: 0.66, far: 1.35 }), hour: 12.5 }, { ...frame({ x: best[1], y: 12, z: best[2], dist: 520, yaw: 1.75, pitch: 0.5, far: 1.3 }), hour: 16.8 }, { ...frame({ x: f[1], y: two ? 6 : 4, z: f[2], dist: two ? 78 : 60, yaw: f[3] + 0.6, pitch: 0.86, far: two ? 1.4 : 1.3, oyp: 0.2 }), hour: litAt(f[3]) }];
    // Turn the short way round to the house
    for (let i = 1; i < 4; i++) while (keys[i].yaw - keys[i - 1].yaw > Math.PI) keys[i].yaw -= 2 * Math.PI; for (let i = 1; i < 4; i++) while (keys[i].yaw - keys[i - 1].yaw < -Math.PI) keys[i].yaw += 2 * Math.PI;
  };
  const dress = (d) => {
    model.drop([...sale, ...sold, ...room]); room = []; sale = tags(host, d, 'sale'); sold = tags(host, d, 'sold'); show([...sale, ...sold], false); plan(d); const last = d.sold.map((q) => q[2]).sort().at(-1);
    $('[data-n]', box).textContent = d.sold.length; $('[data-last]', box).textContent = month(last); $('[data-mid]', box).textContent = money(middle(d.sold.map((q) => q[1]))); const q = d.sale[home]; $('[data-open]', box).href = `${root}homes/${q.id}.html`; $('[data-walk]', box).href = `${root}living-neighborhood.html?home=${home}#${model.id}`;
  };
  const house = () => { if (model.house || !model.d) return; const q = model.d.sale[home], b = model.d.b[q.b], doll = dollhouse(b, q, model.mat, model.depth); model.unfold(doll, q.b); model.u.uClear.value.set(b[1], b[2], 27, model.u.uClear.value.w); room = rooms(host, doll); };
  const apply = () => {
    const i = Math.min(2, Math.floor(s)), t = still ? s - i : smooth(0.12, 0.88, s - i), a = keys[i], b = keys[i + 1], v = {}; if (!a) return;
    for (const k of VIEW) v[k] = k === 'dist' ? Math.exp(mix(Math.log(a[k]), Math.log(b[k]), t)) : mix(a[k], b[k], t);
    const k = i + t; v.yaw += drift * (1 - smooth(0, 1, k)); v.sale = smooth(0.35, 0.9, k) * (1 - smooth(1.15, 1.6, k)); if (asked) v.sale = Math.max(v.sale, 1 - smooth(0.05, 0.3, k)); v.sold = smooth(1.4, 2, k) * (1 - smooth(2.15, 2.5, k)); v.clear = smooth(2.35, 2.7, k);
    if (manual && Math.abs(goal - manual.s) > 0.35) manual = null; v.hour = manual ? mix(model.hour, manual.v, 0.25) : mix(a.hour, b.hour, t); if (k > 1.7) house(); else if (k < 1.5 && model.house) { model.fold(); model.drop(room); room = []; }
    v.open = still ? +(k > 2.9) : smooth(2.72, 3, k); model.set(v); if (model.house) moveRooms(room, model.house); show(room, k > 2.96); sale.forEach((l, n) => { l.show = v.sale > 0.5 && (!asked || k > 0.35 || asked.has(`${id}-${n}`)); }); show(sold, v.sold > 0.7);
    if (!manual && Math.abs(v.hour - +$('[data-sun]', host).value) > 0.03) clockTo(v.hour);
  };
  const read = () => { const r = box.getBoundingClientRect(), p = clamp(-r.top / (r.height - innerHeight)); goal = Math.min(3, p * 3.35); if (still) goal = Math.round(goal); const n = Math.round(goal); if (n !== step) { says.forEach((e, i) => { e.style.setProperty('--way', i > n ? 1 : -1); e.classList.toggle('on', i === n); e.inert = i !== n; }); step = n; host.classList.toggle('away', n > 0); } model.wake(); };
  says.forEach((e, i) => { e.inert = i > 0; }); addEventListener('scroll', () => { if (now === scene && ready) read(); }, { passive: true }); addEventListener('resize', () => { if (model?.d && now === scene) { plan(model.d); apply(); } });
  if (matchMedia('(hover:hover)').matches && !still) host.addEventListener('pointermove', (e) => { lean = [(e.clientX / innerWidth - 0.5) * -0.16, (e.clientY / innerHeight - 0.5) * 0.09]; model.wake(); });
  scene.beat = (dt) => {
    if (busy) return; const near = 1 - Math.exp(-dt * 5.5); model.sway[0] += (lean[0] - model.sway[0]) * near * 0.5; model.sway[1] += (lean[1] - model.sway[1]) * near * 0.5; if (!still && !model.slow && s < 1) drift += dt * 0.022 * (1 - s);
    s = still ? goal : Math.abs(goal - s) < 0.0004 ? goal : s + (goal - s) * near; apply();
  };
  scene.enter = async () => {
    if (ready) { const same = model.id === id; if (!same) { dress(await model.show(id, { animate: false })); } else { model.drop([...sale, ...sold, ...room]); model.fold(); dress(model.d); } model.set({ rise: 1, snow: weather.on ? weather.snow : 0 }); busy = false; read(); s = goal; apply(); return; }
    ready = true; const seen = (() => { try { return sessionStorage.getItem('dived'); } catch { return 1; } })(), fly = !seen && !still && scrollY < 40 && !navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType ?? '');
    if (fly) { model.space = 1; model.flying = true; host.classList.add('diving'); model.paint(); }
    const [d, dive] = await Promise.all([model.show(id, { animate: false }), fly ? Promise.race([new Dive(root, model.small).load().catch(() => null), wait(9000)]) : null]); dress(d); const k = keys[0];
    if (dive) {
      try { sessionStorage.setItem('dived', '1'); } catch { /* it plays again next time */ }
      const skip = $('[data-skip]', host); skip.hidden = false; let cut = false; const stop = () => { if (cut || !busy) return; cut = true; model.halt(); model.skipDive(); model.set(only(k)); void model.to({ rise: 1 }, 1600, (t) => t); }, events = ['wheel', 'touchmove', 'keydown'];
      skip.addEventListener('click', stop); events.forEach((e) => addEventListener(e, stop, { passive: true })); model.set({ hour: k.hour }); await model.land(dive, only(k), { onSpace: () => { host.classList.remove('diving'); } }); events.forEach((e) => removeEventListener(e, stop)); skip.hidden = true;
    } else { model.space = 0; model.flying = false; model.tone(); model.set({ ...only(k), yaw: k.yaw - 0.35, hour: k.hour }); if (scrollY < innerHeight / 2) await Promise.all([model.to({ rise: 1 }, 2600, (t) => t), model.to({ yaw: k.yaw }, 2600)]); else model.set({ rise: 1 }); }
    host.classList.remove('diving'); busy = false; read(); s = scrollY < innerHeight / 2 ? s : goal; weather.offer($('[data-now]', host), (v) => { manual = { v, s: goal }; clockTo(v); }, () => { manual = null; });
  };
  // A search in plain words: fly to each home that matches
  const list = $('[data-matches]', host), press = () => $$('[data-go]', host).forEach((o) => { const on = o.dataset.go === id, bar = o.parentElement; o.setAttribute('aria-pressed', on); if (on) bar.scrollTo({ left: o.offsetLeft - bar.offsetLeft - (bar.clientWidth - o.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' }); }), idle = async () => { for (let i = 0; busy && i < 80; i++) await wait(100); };
  const clear = async () => { if (!asked) return; asked = front = null; tour++; list.hidden = true; host.classList.remove('asking'); dispatchEvent(new Event('model:tone')); drift = 0; plan(model.d); busy = true; await model.to({ ...only(keys[0]), hour: keys[0].hour, sale: 0 }, 1600); busy = false; model.wake(); };
  const fly = async (m, found) => {
    const mine = ++tour; $$('.picks button', list).forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === m.id)); const at = found.indexOf(m);
    $('.pick', list).replaceChildren(h('p', {}, h('b', {}, money(m.price)), ` ${m.beds} bed, ${m.baths} bath, ${m.sqft.toLocaleString('en-US')} sq ft`, h('br'), `${m.street}, ${m.name}`), h('div', { class: 'acts' }, h('a', { class: 'btn red', href: `${root}homes/${m.id}.html` }, 'Look inside'), found.length > 1 ? h('button', { type: 'button', class: 'btn', onclick: () => void fly(found[(at + 1) % found.length], found) }, 'Next home') : null));
    busy = true; home = m.i; show([...sale, ...sold], false); model.place(); let d = model.d; if (model.id !== m.hood) { id = m.hood; press(); d = await model.show(id).catch(() => null); if (mine !== tour) return; if (!d) { busy = false; return; } void model.to({ rise: 1 }, 1700, (t) => t); }
    const b = d.b[d.sale[m.i].b]; front = { ...frame({ x: b[1], y: 3, z: b[2], dist: 210, yaw: b[3] + 0.55, pitch: 0.52, ox: 0.2, far: 1.2, oyp: 0.22 }), hour: litAt(b[3]) }; drift = 0; manual = null; dress(d); sale.forEach((l, n) => { l.el.classList.toggle('chosen', n === m.i); l.show = asked.has(`${id}-${n}`); l.w = 0; });
    await model.to({ ...only(front), hour: front.hour, sale: 1 }, 2400); if (mine !== tour) return; front.yaw = model.view.yaw; plan(d); clockTo(front.hour); s = goal; busy = false; model.wake();
  };
  addEventListener('homes:ask', (e) => {
    if (!model || model.off || host.classList.contains('flat')) return; e.preventDefault(); const { found, said } = e.detail; if (goal > 0.1) scrollTo({ top: 0, behavior: 'instant' });
    void idle().then(() => { asked = new Set(found.map((m) => m.id)); host.classList.add('asking'); dispatchEvent(new Event('model:tone')); list.hidden = false; list.replaceChildren(h('div', { class: 'said' }, h('p', { role: 'status' }, h('b', {}, `${found.length} ${found.length === 1 ? 'home' : 'homes'}`), ` ${said}`), h('button', { type: 'button', class: 'linkish', onclick: () => void clear() }, 'Clear')), h('div', { class: 'picks', role: 'group', 'aria-label': 'Homes that match' }, ...found.map((m) => h('button', { type: 'button', 'data-id': m.id, 'aria-label': `${money(m.price)}, ${m.street}, ${m.name}`, onclick: () => void fly(m, found) }, short(m.price)))), h('div', { class: 'pick' }), h('p', { class: 'fine' }, 'Sample listings.')); return fly(found[0], found); });
  });
  $$('[data-go]', host).forEach((b) => b.addEventListener('click', async () => { if (busy || b.dataset.go === id) return; if (asked) { asked = front = null; tour++; list.hidden = true; host.classList.remove('asking'); model.set({ sale: 0 }); } busy = true; id = b.dataset.go; home = id === box.dataset.place ? +box.dataset.feature : 0; $$('[data-go]', host).forEach((o) => o.setAttribute('aria-pressed', o === b)); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still ? 'auto' : 'smooth' }); show([...sale, ...sold], false); const d = await model.show(id).catch(() => null); if (d) { dress(d); await Promise.all([model.to({ rise: 1 }, 2000, (t) => t), model.to(only(keys[0]), 1400)]); drift = 0; } busy = false; model.wake(); }));
  return scene;
}

// ---- Real weather, from the National Weather Service
const weather = {
  on: false, snow: 0,
  async offer(button, light, back) {
    const [lat, lon] = document.body.dataset.weather.split(','); let p; try { const at = await (await fetch(`https://api.weather.gov/points/${lat},${lon}`)).json(); p = (await (await fetch(at.properties.forecastHourly)).json()).properties.periods[0]; } catch { return; } if (!p) return;
    const words = `${p.temperature}° and ${p.shortForecast.toLowerCase().replace(/^(chance|slight chance)/, 'a $1 of').replace('a chance of ', 'maybe ').replace('a slight chance of ', 'maybe ')}`; button.textContent = `Right now: ${words}`; button.setAttribute('aria-pressed', 'false'); button.hidden = false; this.snow = /snow|flurr|blizzard/i.test(p.shortForecast) ? 1 : 0;
    button.addEventListener('click', () => {
      this.on = !this.on; button.setAttribute('aria-pressed', this.on); if (this.snow) model.snow(this.on); if (!this.on) { back(); model.wake(); return; }
      // Fit today's daylight onto the model's long June day
      const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(), g = (t) => +f.find((x) => x.type === t).value, hour = g('hour') + g('minute') / 60, n = Math.floor((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 0)) / 864e5), dec = 0.409 * Math.sin((2 * Math.PI * (n - 81)) / 365), half = (Math.acos(-Math.tan(0.735) * Math.tan(dec)) * 12) / Math.PI, noon = n > 66 && n < 306 ? 12.87 : 11.87, t = (hour - noon + half) / (2 * half);
      light(t < 0 || t > 1 ? 21.8 : 5.8 + t * 14.4); model.wake();
    });
  },
};

// ---- One home, opened up
function home(host) {
  const scene = { host }, buttons = $$('[data-view]', host); let view = 'open', doll, room = [], b, q, open = 0, spread = 0, turn = 0, busy = false; let near = 26; const clockTo = sunbar(host, null, (v) => model.set({ hour: v }));
  const views = () => { const r = b[3], top = Math.max(b[4], 5), two = doll.plan.tall ? 1 : 0; return {
    street: frame({ x: b[1], y: 2.6, z: b[2], dist: 44, yaw: r + 0.28, pitch: 0.12, far: 1.5, oyp: 0.12 }), open: frame({ x: b[1], y: two ? 7 : 4, z: b[2], dist: (two ? 74 : 54) * Math.max(1, doll.wide / 15), yaw: r + 0.6, pitch: 0.74, far: two ? 1.6 : 1.35, oyp: two ? 0.14 : 0.17 }),
    plan: frame({ x: b[1] + (two ? Math.cos(r) * (doll.wide + 1.5) / 2 : 0), y: 0, z: b[2] - (two ? Math.sin(r) * (doll.wide + 1.5) / 2 : 0), dist: (two ? 88 : 46) * Math.max(1, doll.wide / 15), yaw: r, pitch: 1.5707, far: two ? 1.8 : 1.55, oyp: 0.16 }), block: frame({ x: b[1], y: top, z: b[2], dist: 250, yaw: r + 0.5, pitch: 0.55, far: 1.3 }) }; };
  const look = async (name, ms = 1700) => {
    view = name; buttons.forEach((o) => o.setAttribute('aria-pressed', o.dataset.view === name)); show(room, false); const mine = ++turn, roofless = name === 'open' || name === 'plan', from = [open, spread], goal = [roofless ? 1 : 0, name === 'plan' ? 1 : 0]; busy = true; const nearTo = name === 'street' ? 56 : 26, nearFrom = near;
    void model.to({ ...only(views()[name]), clear: name === 'block' ? 0 : 1 }, ms); const t0 = performance.now(), len = still ? 0 : ms;
    await new Promise((done) => { scene.tween = () => { const t = len ? clamp((performance.now() - t0) / len) : 1, k = ease(t); open = mix(from[0], goal[0], k); spread = mix(from[1], goal[1], k); near = mix(nearFrom, nearTo, k); model.u.uClear.value.z = near; set(); if (t >= 1 || mine !== turn) { scene.tween = null; done(); } else model.wake(); }; model.wake(); });
    if (mine !== turn) return; busy = false; moveRooms(room, doll); show(room, roofless); model.wake();
  };
  const set = () => { doll.spread(spread); model.open = -1; model.set({ open }); doll.roof.visible = spread < 0.5; };
  let spin = 0; const lean = [0, 0]; if (!still) host.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; lean[0] = (e.clientX / innerWidth - 0.5) * -0.7; lean[1] = (e.clientY / innerHeight - 0.5) * 0.3; model.wake(); });
  // Drag sideways to turn the house
  let grab = null; host.addEventListener('pointerdown', (e) => { if (e.target === model.canvas || e.target.closest('.labels')) grab = [e.clientX, spin]; }); addEventListener('pointermove', (e) => { if (grab) { spin = grab[1] - (e.clientX - grab[0]) * 0.008; model.wake(); } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { grab = null; });
  scene.beat = (dt) => { scene.tween?.(); const k = 1 - Math.exp(-dt * 5), on = view === 'plan' ? 0 : 1; model.sway[0] += ((lean[0] + spin) * on - model.sway[0]) * k; model.sway[1] += (lean[1] * on - model.sway[1]) * k; if (on && Math.abs(lean[0] + spin - model.sway[0]) > 0.001) model.wake(); };
  scene.enter = async () => {
    const d = model.id === host.dataset.place ? model.d : await model.show(host.dataset.place, { animate: false, yard: true }); model.fold(); model.drop(room); q = d.sale[+host.dataset.house]; b = d.b[q.b]; doll = dollhouse(b, q, model.mat, model.depth); model.unfold(doll, q.b); model.u.uClear.value.set(b[1], b[2], near = 56, 1); room = rooms(host, doll);
    const first = !host.classList.contains('ready'); const day = litAt(b[3]); model.set({ rise: 1, sale: 1, sold: 0, snow: 0, hour: day }); clockTo(day); open = first ? 0 : open; spread = 0; set(); if (first) { model.set(only(views().street)); model.draw(); host.classList.add('ready'); dispatchEvent(new Event('model:tone')); await wait(still ? 0 : 500); } void look(view, first ? 2400 : 0);
  };
  buttons.forEach((o) => o.addEventListener('click', () => void look(o.dataset.view))); return scene;
}

// ---- A neighborhood page
function hood(host) {
  const scene = { host }; let sale = [], sold = [], drift = 0, busy = true, layer = 'sale'; const clockTo = sunbar(host, null, (v) => model.set({ hour: v }));
  const put = (name, ms = 900) => { layer = name; $$('[data-layer]', host).forEach((o) => o.setAttribute('aria-pressed', o.dataset.layer === name)); show(sale, name === 'sale'); show(sold, name === 'sold'); void model.to({ sale: +(name === 'sale'), sold: +(name === 'sold') }, ms); };
  $$('[data-layer]', host).forEach((o) => o.addEventListener('click', () => put(o.dataset.layer)));
  const v = () => frame({ x: 0, y: 0, z: 0, dist: 1650, yaw: 0.7, pitch: 0.58, far: 1.6, oyp: 0.13 });
  scene.beat = (dt) => { if (busy || still || model.slow) return; drift += dt * 0.03; model.set({ yaw: v().yaw + drift }); };
  scene.enter = async () => { const fresh = model.id !== host.dataset.place, d = fresh ? await model.show(host.dataset.place, { animate: false }) : model.d; model.fold(); model.drop([...sale, ...sold]); sale = tags(host, d, 'sale'); sold = tags(host, d, 'sold'); show([...sale, ...sold], false); model.set({ ...only(v()), yaw: v().yaw + drift, hour: 17.2, clear: 0, snow: 0, sale: 0, sold: 0 }); clockTo(17.2); if (fresh) await model.to({ rise: 1 }, 2400, (t) => t); else model.set({ rise: 1 }); put(layer); busy = false; };
  return scene;
}

// ---- Address lookup: fly to the house and tag what its neighbors got
function value(host) {
  const scene = { host }; let list = [], drift = 0, busy = true, hit = null; const v = () => frame({ x: 0, y: 0, z: 0, dist: 1900, yaw: 0.5, pitch: 0.62, far: 1.5, oyp: 0 }); let base = null;
  const see = h('a', { class: 'btn sun', href: '#report' }, 'See the full report'); see.hidden = true; $('.say .fine', host).before(see);
  const go = async (r) => {
    hit = r; const { hid, near } = await report(r); busy = true; model.drop(list); list = []; if (model.id !== hid) { await model.show(hid); await model.to({ rise: 1 }, 1500, (t) => t); }
    const b = model.d.b[r[10]], layer = $('.labels', host), add = (o, text, cls, rank) => { const w = model.d.b[o[10]], el = h('div', { class: `tag ${cls}` }, h('span', {}, text)); layer.append(el); list.push(model.label(el, w[1], w[4] + 0.5, w[2], rank)); return w; };
    model.u.uPick.value = r[10]; add(r, r[0], '', 9); const far = Math.max(90, ...near.map((o) => { const w = add(o, money(o[9][0][1]), 'sold', 1); return Math.hypot(w[1] - b[1], w[2] - b[2]); }));
    base = frame({ x: b[1], y: 0, z: b[2], dist: clamp(far * 3, 260, 1200), yaw: b[3] + 0.5, pitch: 0.7, far: 1.2, oyp: -0.16 }); show(list, false); await model.to({ ...only(base), clear: 0 }, 2600); show(list, true); drift = 0; busy = false; see.hidden = false; model.wake();
  };
  addEventListener('home:found', (e) => { if (now === scene && base) void go(e.detail); else hit = e.detail; });
  scene.beat = (dt) => { if (busy || still || model.slow) return; drift += dt * 0.025; model.set({ yaw: base.yaw + drift }); };
  scene.enter = async () => { if (window.homeFound && !hit) hit = window.homeFound; base = v(); if (!model.d) await model.show(host.dataset.place, { animate: false }); model.set({ ...only(base), hour: 10.5, rise: hit ? 1 : 0, sale: 0, sold: 0, clear: 0 }); if (hit) { await go(hit); return; } await model.to({ rise: 1 }, 2400, (t) => t); busy = false; if (hit) void go(hit); };
  return scene;
}

// ---- The last word on every page: the same streets after dark
function evening(host) {
  const scene = { host }; let drift = 0; const v = () => frame({ x: 0, y: 0, z: 0, dist: 1150, yaw: 2.2, pitch: 0.42, far: 1.5, oyp: 0.18 });
  scene.beat = (dt) => { if (still || model.slow) return; drift += dt * 0.03; model.set({ yaw: v().yaw + drift }); };
  scene.enter = async () => { if (!model.d) await model.show(host.dataset.place, { animate: false }); model.fold(); model.u.uPick.value = -1; model.sway = [0, 0]; model.set({ ...only(v()), yaw: v().yaw + drift, hour: 20.6, rise: 1, sale: 0, sold: 0, clear: 0 }); void model.to({ hour: 21.5 }, 3500); };
  return scene;
}

export function start() {
  const scenes = [...$$('[data-story]').map(story), ...$$('[data-house]').map(home), ...$$('[data-hoodstage]').map(hood), ...$$('[data-value]').map(value), ...$$('[data-night-stage]').map(evening)]; if (!scenes.length) return;
  const seen = new Map(), swap = async (scene) => {
    if (now === scene) return; if (!model) { try { model = new Model(scene.host, { base: root, still }); } catch (e) { fall(); throw e; } model.listeners.push(() => dispatchEvent(new Event('model:tone'))); model.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); model.off = true; fall(); }); if (location.search.includes('debug')) window.model = model; } else { model.halt(); model.labels.forEach((l) => { l.show = false; }); model.place(); model.adopt(scene.host); }
    now = scene; model.beat = (dt) => { if (now === scene) scene.beat?.(dt); }; await scene.enter();
  };
  const fall = () => { for (const s of scenes) { const id = s.host.dataset.place ?? s.box?.dataset.place; s.host.style.background = `center/cover url(${root}img/places/${id}-air.webp)`; s.host.classList.remove('diving'); s.host.classList.add('flat'); s.box?.classList.add('flat'); s.host.dataset.night = ''; s.host.style.color = '#fff'; } dispatchEvent(new Event('model:tone')); };
  const eyes = new IntersectionObserver((l) => { l.forEach((e) => seen.set(e.target, e.intersectionRatio)); const best = scenes.map((s) => [seen.get(s.host) ?? 0, s]).sort((a, b) => b[0] - a[0])[0]; if (best[0] > 0) void swap(best[1]).catch((e) => console.warn(e)); }, { threshold: [0, 0.05, 0.3, 0.6], rootMargin: '10% 0px' });
  scenes.forEach((s) => eyes.observe(s.host));
}
