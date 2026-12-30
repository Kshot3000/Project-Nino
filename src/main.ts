import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';
import { agentCard, embedded, loadAgent, onAgent, openContact } from './agent';
import { Rig, type Mode } from './camera';
import { $, h } from './dom';
import { monthly, story } from './story';
import type { Building, Listing, PlaceData, PlaceInfo, Quality, RegionData, Season } from './types';
import { clamp, distance, money, shortMoney } from './util';
import { Grass } from './world/grass';
import { Interior } from './world/interior';
import { makeMaterials, shared } from './world/materials';
import { Place, type Track } from './world/place';
import { loadProps } from './world/props';
import { Region } from './world/region';
import { Sky } from './world/sky';
import { loadTrees } from './world/trees';

const canvas = $<HTMLCanvasElement>('view'), panel = $('panel'), labels = $('labels');
const params = new URLSearchParams(location.search), mobile = params.get('q') === 'low' || (params.get('q') !== 'high' && (matchMedia('(pointer: coarse)').matches || innerWidth < 700));
const quality: Quality = mobile ? { mobile, shadow: 2048, ao: false, grass: 9000, ratio: 1.5, treeNear: 38 } : { mobile, shadow: 4096, ao: true, grass: 70000, ratio: 1.75, treeNear: 72 };

/** One broken pixel would spread over the whole picture in the glow pass, so drop those first. */
const CLEAN = { uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 u;void main(){vec3 c=texture2D(tDiffuse,u).rgb;bvec3 ok=lessThan(abs(c),vec3(1e4));gl_FragColor=vec4(ok.x&&ok.y&&ok.z?clamp(c,0.,40.):vec3(0.),1.);}' };

async function getJSON<T>(path: string, progress?: (f: number) => void, size = 1e6): Promise<T> {
  const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); if (!r.body || !progress) return r.json() as Promise<T>;
  const rd = r.body.getReader(), parts: Uint8Array<ArrayBuffer>[] = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; progress(Math.min(0.98, n / size)); }
  return JSON.parse(await new Blob(parts).text()) as T;
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, quality.ratio); renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.74;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), rig = new Rig(canvas), sky = new Sky(renderer, scene, quality.shadow), mats = makeMaterials(), grass = new Grass(quality.grass); scene.add(grass.mesh);

  const bar = $<HTMLProgressElement>('bar'), info = await getJSON<RegionData>('./data/region.json', (f) => (bar.value = f), 1.78e6);
  bar.value = 1; $('loadtext').textContent = 'Placing 76,000 buildings'; await new Promise((r) => setTimeout(r, 30));
  const region = new Region(info, mats, quality); scene.add(region.group);

  const models = loadTrees(mats), props = loadProps(mats); await loadAgent();

  // Picture quality passes, on computers only
  let composer: EffectComposer | undefined, ao: N8AOPass | undefined;
  if (quality.ao) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    ao = new N8AOPass(scene, rig.cam, 4, 4); Object.assign(ao.configuration, { aoRadius: 1.6, distanceFalloff: 1, intensity: 2.4, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false }); ao.setQualityMode('Medium'); ao.beautyRenderTarget.samples = 4;
    composer.addPass(ao); composer.addPass(new ShaderPass(CLEAN)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.5, 1.1)); composer.addPass(new OutputPass()); composer.addPass(new SMAAPass());
  }
  const resize = () => { const w = innerWidth, hh = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, hh, false); composer?.setPixelRatio(ratio); composer?.setSize(w, hh); rig.cam.aspect = w / hh; rig.cam.updateProjectionMatrix(); sheet(); };
  const sheet = () => document.documentElement.style.setProperty('--sheet', innerWidth <= 820 ? `${panel.offsetHeight}px` : '0px');
  // The panel covers part of the picture, so aim the camera at the middle of what's left.
  let sx = 0, sy = 0; const shiftView = () => {
    const wide = innerWidth > 820, open = panel.offsetHeight > 0, tx = wide && open ? -182 : 0, ty = !wide && open ? panel.offsetHeight / 2 - 30 : 0; if (Math.abs(sx - tx) + Math.abs(sy - ty) < 0.3) return;
    sx += (tx - sx) * 0.12; sy += (ty - sy) * 0.12; rig.cam.setViewOffset(innerWidth, innerHeight, sx, sy, innerWidth, innerHeight);
  };
  addEventListener('resize', () => { rig.cam.setViewOffset(innerWidth, innerHeight, sx, sy, innerWidth, innerHeight); });
  addEventListener('resize', resize); new ResizeObserver(sheet).observe(panel);

  // State
  let hour = 16.6, season: Season = 'summer', place: Place | null = null, where: PlaceInfo | null = null, picked: number | null = null, inside: Interior | null = null, drive: { t: Track; d: number; dir: number; name: string } | null = null, ticket = 0, shots: HTMLCanvasElement[] = [], shadowDirty = 3, listing: Listing | null = null, stop = 0;
  const light = () => { sky.set(hour, season === 'winter'); shared.uSnow.value = season === 'winter' ? 1 : 0; shadowDirty = 3; const m = Math.round((hour % 1) * 60 / 5) * 5, hh = Math.floor(hour) + (m === 60 ? 1 : 0); $('clock').textContent = `${((hh + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${hh % 24 < 12 ? 'am' : 'pm'}`; };

  // Labels that stick to places in the world
  interface Pin { el: HTMLElement; p: THREE.Vector3; far: number; near?: number }
  let pins: Pin[] = [];
  const setPins = (list: Pin[]) => { labels.replaceChildren(...list.map((p) => p.el)); pins = list; };
  const pin = (cls: string, text: string, x: number, y: number, z: number, far: number, click?: () => void): Pin => ({ el: h(click ? 'button' : 'div', { class: `pin ${cls}`, ...(click ? { onclick: click } : {}) }, h('i', {}, text)), p: new THREE.Vector3(x, y, z), far });
  const v = new THREE.Vector3();
  const movePins = () => { const w = innerWidth, hh = innerHeight; for (const p of pins) { v.copy(p.p); const d = v.distanceTo(rig.cam.position); v.project(rig.cam); const on = !inside && v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && d < (rig.cam.position.y < 12 ? Math.min(p.far, 210) : p.far) && !(p.near && d < p.near); p.el.style.opacity = on ? '1' : '0'; p.el.style.visibility = on ? 'visible' : 'hidden'; if (on) { p.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * hh).toFixed(1)}px)`; p.el.style.zIndex = String(10000 - Math.min(9999, Math.round(d))); } } };

  let toastTimer = 0; const toast = (t: string) => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => ($('toast').hidden = true), 4200); };
  const show = (strip: boolean, ...kids: (Node | string | null)[]) => { panel.replaceChildren(...kids.filter((x): x is Node | string => x !== null)); panel.classList.toggle('strip', strip); panel.scrollTop = 0; sheet(); };
  const crumbs = (town?: string, spot?: string) => { const sep = () => h('span', {}, '›'); $('crumbs').replaceChildren(town ? h('button', { onclick: () => goRegion() }, 'Towns') : h('b', {}, 'Four towns, Illinois'), ...(town ? [sep(), spot ? h('button', { onclick: () => goTown(town) }, town) : h('b', {}, town)] : []), ...(spot ? [sep(), h('b', {}, spot.replace(` ${town}`, ''))] : [])); };
  const setHash = (id: string) => { if (location.hash.slice(1) === id) return; try { history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search); } catch { /* some embeds don't allow it */ } };
  const hint = (t: string) => ($('hint').textContent = t);

  const setMode = (m: Mode) => {
    document.querySelectorAll<HTMLButtonElement>('#modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m))); $('go').hidden = !(mobile && (m === 'walk' || m === 'inside')); $('street').hidden = m !== 'walk' && m !== 'drive';
    document.body.classList.toggle('moving', m === 'walk' || m === 'drive'); sheet();
    if (m !== 'drive') drive = null; $('street').textContent = '';
    hint(m === 'fly' ? 'Drag to move, scroll to zoom, right-drag to turn' : m === 'walk' ? 'Drag to look, click the ground to walk there, or use W A S D' : m === 'drive' ? 'Drag to look around' : 'Drag to look around');
  };
  const town = (n: string) => info.towns.find((t) => t.name === n)!;
  const spots = (n: string) => info.places.filter((p) => p.town === n);
  const leavePlace = () => { ticket++; stopTour(); tab = 'sale'; albums.clear(); if (inside) closeInside(); if (place) { place.dispose(); place = null; region.clear(null, season); } where = null; picked = null; listing = null; $('modes').hidden = $('find').hidden = true; $('hits').hidden = true; setMode('fly'); rig.collide = undefined; shadowDirty = 3; };
  const fit = () => (innerWidth < 820 ? 1.75 : 1);

  function goRegion(time = 2.4) {
    leavePlace(); crumbs(); setHash(''); rig.bounds = { x: 0, z: 0, half: 9000, min: 700, max: 30000 };
    setPins(info.towns.map((t) => pin('town', t.name, t.x, 60, t.z, 1e6, () => goTown(t.name))));
    show(false, h('h2', {}, 'Pick a town'), h('div', { class: 'rows' }, ...info.towns.map((t) => h('button', { onclick: () => goTown(t.name) }, h('b', {}, t.name), h('span', {}, `${t.homes.toLocaleString('en-US')} buildings, ${spots(t.name).length === 1 ? '1 neighborhood' : `${spots(t.name).length} neighborhoods`} to walk`)))));
    return rig.flyTo({ x: 200, z: innerWidth < 820 ? 1200 : 1500, dist: innerWidth < 820 ? 27000 : 12600, yaw: 0.12, pitch: -0.68 }, time);
  }
  function goTown(name: string, time = 2.4) {
    leavePlace(); const t = town(name), s = spots(name); crumbs(name); setHash(name.toLowerCase().replace(/ /g, '-')); rig.bounds = { x: t.x, z: t.z, half: 5000, min: 350, max: 16000 };
    setPins([...s.map((p) => pin('spot', p.name, p.x, 30, p.z, 1e6, () => void goPlace(p))), ...info.towns.filter((o) => o !== t).map((o) => pin('town', o.name, o.x, 60, o.z, 1e6, () => goTown(o.name)))]);
    show(false, h('h2', {}, name), h('p', { class: 'small' }, 'Choose a neighborhood to go down to its streets.'), h('div', { class: 'rows' }, ...s.map((p) => h('button', { onclick: () => void goPlace(p) }, h('b', {}, p.name), h('span', {}, p.blurb)))), agentCard(() => contact()));
    const cx = s.reduce((a, p) => a + p.x, 0) / s.length, cz = s.reduce((a, p) => a + p.z, 0) / s.length; return rig.flyTo({ x: cx, z: cz + 300, dist: (s.length > 1 ? 7800 : 4200) * fit(), yaw: 0, pitch: -0.82 }, time);
  }

  async function goPlace(p: PlaceInfo, time = 2.6) {
    leavePlace(); const mine = ++ticket; where = p; crumbs(p.town, p.name); setHash(p.id); setPins([]); show(false, h('h2', {}, p.name), h('p', { class: 'small' }, 'Building the streets and homes…'));
    rig.bounds = { x: p.x, z: p.z, half: p.half, min: 28, max: 2600 };
    try {
      const [data, trees, detail] = await Promise.all([getJSON<PlaceData>(`./data/${p.id}.json`), models, props, rig.flyTo({ x: p.x, z: p.z, dist: 1500, yaw: 0.35, pitch: -0.75 }, time)]); if (mine !== ticket) return;
      await new Promise((r) => setTimeout(r, 40)); place = new Place(data, mats, quality, ['Palatine', 'Arlington Heights', 'Mount Prospect'].includes(p.town), trees, detail); place.setSeason(season); scene.add(place.group); region.clear(data, season); grass.reset();
      const pl = place; rig.collide = (x, z) => { const [a, b] = pl.pushOut(x - data.x, z - data.z); return [a + data.x, b + data.z]; };
      $('modes').hidden = false; $('find').hidden = false; photograph(pl); homes(); placePins(); shadowDirty = 3;
      await rig.flyTo({ x: p.x, z: p.z + 40, dist: 520 * (innerWidth < 820 ? 1.2 : 1), yaw: 0.35, pitch: -0.56 }, 2.2); if (mine === ticket) openLink();
    } catch (e) { console.error(e); if (mine === ticket) show(false, h('h2', {}, p.name), h('p', {}, 'This neighborhood didn’t load. Check your connection and try again.'), h('button', { class: 'btn main', onclick: () => void goPlace(p) }, 'Try again')); }
  }

  /** Links can open one home (?home=2) or look up an address (?find=100 main), once. */
  let linked = false; const openLink = () => {
    if (linked || !place) return; linked = true; const n = params.get('home'), s = (params.get('find') ?? '').trim().toLowerCase();
    if (n !== null && place.data.listings[+n]) openListing(+n);
    else if (s) { const i = place.data.buildings.findIndex((b) => (b.n ?? '').toLowerCase().includes(s) || (b.t ?? '').toLowerCase().includes(s)); if (i >= 0) openHouse(i); else toast(`No match for “${params.get('find')!.trim()}” in ${where!.name}`); }
  };

  const world = (b: Building, u: number, w: number): [number, number] => { const c = Math.cos(b.r), s = Math.sin(b.r); return [place!.data.x + b.x + u * c + w * s, place!.data.z + b.z - u * s + w * c]; };
  const front = (b: Building) => (b.w ? Math.max(...b.w.map((r) => r[3])) : 10);

  /** Of a few places to stand, the one where trees hide the least of the house. */
  const bestSpot = (p: Place, b: Building, tx: number, tz: number, outs: number[], sides: number[]): [number, number] => {
    let best: [number, number] = [tx, tz], score = -1e9; const f = front(b); for (const o of outs) for (const u of sides) { const s = world(b, u, f + o), v = Math.min(1.5, p.clearance(s[0], s[1], tx, tz)) - Math.abs(u) * 0.02 - outs.indexOf(o) * 0.12; if (v > score) { score = v; best = s; } } return best;
  };

  /** Take a small picture of each home for its card, from the street in front of it. */
  function photograph(p: Place) {
    const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 3000), W = mobile ? 380 : 640, H = Math.round((W * 9) / 16), size = renderer.getSize(new THREE.Vector2()); shots = [];
    scene.updateMatrixWorld(); sky.refresh(); renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    for (const l of p.data.listings) {
      const b = p.data.buildings[l.b]!, f = front(b), [tx, tz] = world(b, 0, f - 3), [x, z] = bestSpot(p, b, tx, tz, [15, 18, 12], [6, -6, 9, -9, 2, -2, 12, -12]); cam.position.set(x, 3.4, z); cam.lookAt(tx, 2.5, tz); cam.updateMatrixWorld(); p.update(0, cam.position, sky.night); sky.follow(new THREE.Vector3(tx, 0, tz), 45); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam);
      const c = h('canvas', { width: W, height: H, role: 'img', 'aria-label': `3D view of the home on ${l.street}` }) as HTMLCanvasElement; c.getContext('2d')!.drawImage(canvas, 0, 0, W, H); shots.push(c);
    }
    renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); shadowDirty = 3;
  }
  const shot = (i: number) => { const o = shots[i]; if (!o) return h('canvas'); const c = h('canvas', { width: o.width, height: o.height, role: 'img', 'aria-label': o.getAttribute('aria-label') ?? '' }) as HTMLCanvasElement; c.getContext('2d')!.drawImage(o, 0, 0); return c; };
  const facts = (l: Listing) => `${l.beds} bd, ${l.baths} ba, ${l.sqft.toLocaleString('en-US')} sq ft`;

  function placePins() {
    if (!place) return; const d = place.data;
    setPins([...d.listings.map((l, i) => { const b = d.buildings[l.b]!, [x, z] = world(b, 0, 0), p = pin('sale', shortMoney(l.price), x, b.h + 3, z, 1500, () => openListing(i)); p.near = 13; if (picked === l.b) p.el.classList.add('on'); return p; }), ...d.labels.map(([n, , x, z]) => { const p = pin('info', n, d.x + x, 14, d.z + z, 1100); p.near = 60; return p; })]);
  }
  let tab: 'sale' | 'sold' = 'sale'; const seen: string[] = [], visited: string[] = [];
  /** In a realtor's site, their page opens its own form. The message holds only the sample home, nothing about the visitor. */
  const contact = (l?: Listing) => embedded ? window.parent.postMessage({ type: 'nino:contact', home: l ? { place: where!.id, index: place!.data.listings.indexOf(l), street: l.street, price: l.price } : null }, '*') : openContact(l ? `${money(l.price)}, ${l.street}, ${where!.name} (sample listing)` : where ? `Homes in ${where.name}` : 'A home in the Palatine area', [...seen], [...visited]);
  const month = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  /** Homes the county has a recent sale for, newest first. */
  const sold = () => { const list = place!.data.buildings.flatMap((b, i) => (b.s && b.n ? [{ b, i, date: b.s[0]![0], price: b.s[0]![1] }] : [])).sort((a, b) => (a.date < b.date ? 1 : -1)), from = list[0] ? `${+list[0].date.slice(0, 4) - 1}${list[0].date.slice(4)}` : ''; return list.filter((x) => x.date >= from); };
  function homes() {
    stopTour(); picked = null; listing = null; const w = where!, recent = sold(), tabs = h('div', { class: 'seg tabs', role: 'group', 'aria-label': 'Which homes' }, ...([['sale', 'For sale'], ['sold', 'Recently sold']] as const).map(([k, n]) => h('button', { 'aria-pressed': String(tab === k), onclick: () => { tab = k; homes(); } }, n)));
    if (tab === 'sold') {
      const prices = recent.map((x) => x.price).sort((a, b) => a - b), mid = prices.length ? (prices[(prices.length - 1) >> 1]! + prices[prices.length >> 1]!) / 2 : 0;
      setPins(recent.slice(0, 40).map((x) => { const [px, pz] = world(x.b, 0, 0), p = pin('sale sold', shortMoney(x.price), px, x.b.h + 3, pz, 1100, () => openHouse(x.i)); p.near = 13; return p; }));
      show(false, h('h2', {}, w.name), tabs, mid ? h('p', {}, h('b', { class: 'big' }, money(Math.round(mid / 1000) * 1000)), ` is the middle price of ${recent.length} recorded sales in the latest 12 months.`) : h('p', {}, 'No recent sales on record here.'),
        h('div', { class: 'rows' }, ...recent.slice(0, 40).map((x) => h('button', { onclick: () => openHouse(x.i) }, h('b', {}, money(x.price)), h('span', {}, `${x.b.n}, ${month(x.date)}`)))), h('p', { class: 'note' }, 'Real sales from the Cook County Assessor. Records run a few months behind, and family transfers may still be included.')); return;
    }
    placePins();
    show(true, h('h2', {}, w.name), h('p', { class: 'small blurb' }, w.blurb), tabs, h('div', { class: 'cards' }, ...place!.data.listings.map((l, i) => h('button', { class: 'card', onclick: () => openListing(i) }, shot(i), h('div', {}, h('b', {}, money(l.price)), h('span', {}, l.street), h('span', {}, facts(l)))))), agentCard(() => contact()), h('p', { class: 'note' }, 'Sample listings with invented prices. Streets, outlines and heights of homes are real; colors, windows and trees are generated.'));
  }
  const nearList = (l: Listing) => h('ul', { class: 'near' }, ...l.near.map(([k, n, m]) => h('li', {}, h('span', {}, h('em', {}, `Nearest ${k === 'Metra station' ? k : k.toLowerCase()}`), n), h('span', {}, distance(m)))));

  /** Pictures of the sample rooms, taken once per listing. */
  const albums = new Map<number, HTMLCanvasElement[]>();
  function album(i: number): HTMLCanvasElement[] {
    const b = place!.data.listings[i]!.b, had = albums.get(b); if (had) return had;
    const room = new Interior(b * 31 + place!.data.id.length, mats, scene.environment, { shadow: 1024 }), cam = new THREE.PerspectiveCamera(58, 16 / 10, 0.1, 100), W = mobile ? 320 : 480, H = Math.round(W / 1.6), size = renderer.getSize(new THREE.Vector2()), was = renderer.toneMappingExposure;
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.toneMappingExposure = 0.95; renderer.shadowMap.needsUpdate = true;
    const list = room.stops.map((s) => { cam.position.set(s.x, 1.5, s.z); cam.rotation.set(-0.08, s.yaw, 0, 'YXZ'); cam.updateMatrixWorld(); renderer.render(room.scene, cam); const c = h('canvas', { width: W, height: H, 'aria-hidden': 'true' }) as HTMLCanvasElement; c.getContext('2d')!.drawImage(canvas, 0, 0, W, H); return c; });
    renderer.toneMappingExposure = was; renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); room.dispose(); shadowDirty = 3; albums.set(b, list); return list;
  }
  const copy = (o: HTMLCanvasElement) => { const c = h('canvas', { width: o.width, height: o.height, 'aria-hidden': 'true' }) as HTMLCanvasElement; c.getContext('2d')!.drawImage(o, 0, 0); return c; };

  function payment(price: number) {
    const out = h('b', { class: 'big' }), down = h('input', { type: 'range', min: 0, max: 60, step: 5, value: 20, 'aria-label': 'Down payment percent' }) as HTMLInputElement, rate = h('input', { type: 'number', min: 0, max: 20, step: 0.125, value: 6.5, inputmode: 'decimal' }) as HTMLInputElement, dv = h('output');
    const run = () => { out.textContent = money(Math.round(monthly(price, +down.value, clamp(+rate.value || 0, 0, 20), 30))); dv.textContent = `${down.value}%, ${money(Math.round((price * +down.value) / 100))}`; }; down.addEventListener('input', run); rate.addEventListener('input', run); run();
    return h('details', { class: 'pay' }, h('summary', {}, 'Estimate the monthly payment'), h('p', {}, out, ' a month'), h('label', {}, h('span', {}, 'Down payment'), dv), down, h('label', {}, h('span', {}, 'Interest rate, %'), rate), h('p', { class: 'note' }, 'Loan payment on a 30-year fixed loan. Property tax, insurance and dues are extra. Use the rate your lender gives you.'));
  }

  function openListing(i: number) {
    if (!place) return; stopTour(); if (inside) closeInside(); listing = place.data.listings[i]!; const l = listing, b = place.data.buildings[l.b]!, st = story(l, b), mine = place; picked = l.b; placePins(); setMode('fly'); if (!seen.includes(`${money(l.price)}, ${l.street}`)) seen.push(`${money(l.price)}, ${l.street}`);
    const names = ['Living', 'Kitchen', 'Dining', 'Bedroom'], thumbs = h('div', { class: 'thumbs' }, ...names.map((n, k) => h('button', { onclick: () => void openInside(i, k) }, h('canvas', { width: 16, height: 10, 'aria-hidden': 'true' }), h('span', {}, n))));
    show(false, h('div', { class: 'hero' }, shot(i), h('span', { class: 'sample' }, 'Sample listing')), h('button', { class: 'back', onclick: () => { homes(); } }, 'Back to homes'), h('p', { class: 'price' }, money(l.price)), h('h3', {}, l.street),
      h('dl', {}, ...([['Beds', l.beds], ['Baths', l.baths], ['Sq ft', l.sqft.toLocaleString('en-US')]] as const).map(([k, val]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(val))))),
      h('button', { class: 'btn main', onclick: () => void tour(i) }, 'Take the tour'), h('div', { class: 'two' }, h('button', { class: 'btn', onclick: () => stand(b) }, 'Stand out front'), h('button', { class: 'btn', onclick: () => void openInside(i) }, 'Step inside')),
      thumbs, h('h3', {}, st.headline), h('p', {}, st.text), h('ul', { class: 'tags' }, ...st.features.map((f) => h('li', {}, f))), h('p', {}, h('b', {}, 'Open house: '), st.openHouse),
      payment(l.price), h('h3', {}, 'Close by, in a straight line'), nearList(l), agentCard(() => contact(l)), h('p', { class: 'note' }, 'The price, rooms, description and open house are invented for this demo. This home is not for sale.'));
    circle(b); setTimeout(() => { if (place !== mine || listing !== l || inside) return; album(i).forEach((c, k) => thumbs.children[k]?.firstElementChild?.replaceWith(copy(c))); }, params.has('test') ? 50 : 2300);
  }

  // The guided tour: around the house, up to the front, then room by room
  let tourId = 0; const cap = $('cap');
  const stopTour = () => { tourId++; cap.hidden = true; document.body.classList.remove('touring'); };
  async function tour(i: number) {
    if (!place) return; stopTour(); const mine = ++tourId, l = place.data.listings[i]!, b = place.data.buildings[l.b]!, st = story(l, b), f = front(b), [hx, hz] = world(b, 0, 2), wide = innerWidth < 820 ? 1.35 : 1, fast = params.has('test');
    const wait = (s: number) => new Promise((r) => setTimeout(r, fast ? 300 : s * 1000)), say = (t: string, sub: string) => { cap.replaceChildren(h('b', {}, t), h('span', {}, sub), h('button', { onclick: () => openListing(i) }, 'End tour')); cap.hidden = false; }, over = () => mine !== tourId;
    document.body.classList.add('touring'); sheet();
    picked = l.b; say(`${money(l.price)} on ${l.street}`, facts(l)); for (const [a, d, p] of [[0.9, 60, -0.5], [-0.7, 44, -0.34]] as const) { await rig.flyTo({ x: hx, z: hz, dist: d * wide, yaw: b.r + a, pitch: p }, 3.6); if (over()) return; }
    const near = [...l.near].sort((x, y) => x[2] - y[2])[0]; say(st.headline, near ? `${near[1]} is ${distance(near[2])} away` : l.street);
    const [tx, tz] = world(b, 0, f), [sx2, sz2] = bestSpot(place, b, tx, tz, [15, 12, 18], [3, -3, 7, -7]); setMode('walk'); document.body.classList.add('touring'); await rig.walkAt(sx2, sz2, Math.atan2(sx2 - tx, sz2 - tz), 0.05, 3.4); if (over()) return; await wait(2.2); if (over()) return;
    const lines = ['Oak floors, a brick fireplace and light from two sides', 'An island for three, stone counters and a gas range', 'A table for four between the kitchen and the garden', 'Room for a queen bed, with morning light'];
    await openInside(i, 0, true); for (let k = 0; k < lines.length; k++) { if (over() || !inside) return; room(k); say(inside.stops[k]!.name === 'Living' ? 'Living room' : inside.stops[k]!.name, lines[k]!); await wait(5.2); }
    if (over()) return; openListing(i); toast('That’s the tour. Look around on your own, or contact the agent.');
  }
  const circle = (b: Building) => {
    const [x, z] = world(b, 0, 2), dist = innerWidth < 820 ? 62 : 46; let yaw = b.r + 0.5, top = -1e9; for (const d of [0.5, -0.5, 0.25, -0.25, 0.75, -0.75, 0, 1, -1]) { const a = b.r + d, v = Math.min(2, place!.clearance(x + Math.sin(a) * dist * 0.8, z + Math.cos(a) * dist * 0.8, x, z)) - Math.abs(Math.abs(d) - 0.5) * 0.8; if (v > top) { top = v; yaw = a; } }
    void rig.flyTo({ x, z, dist, yaw, pitch: -0.42 }, 2);
  };
  function stand(b: Building) { const f = front(b), [x, z] = world(b, 2, f + 13), [px, pz] = rig.collide ? rig.collide(x, z) : [x, z]; setMode('walk'); void rig.walkAt(px, pz, b.r + 0.12, 0.06, 1.8); }
  function openHouse(i: number) {
    if (!place) return; const li = place.data.listings.findIndex((l) => l.b === i); if (li >= 0) return openListing(li);
    const b = place.data.buildings[i]!; if (!b.n && !b.t) return; stopTour(); picked = i; listing = null; const f = b.f, n = (x: number) => x.toLocaleString('en-US');
    if (tab === 'sale') placePins();
    const top: [string, string][] = f ? [['Beds', f.bd ? String(f.bd) : '–'], ['Baths', f.ba ? String(f.ba + (f.hb ?? 0) * 0.5) : '–'], ['Sq ft', f.sf ? n(f.sf) : '–']] : [['Footprint', `${n(Math.round((b.a * 10.764) / 10) * 10)} sq ft`], ['Height', `${Math.round(b.h * 3.281)} ft`]];
    const more: [string, string | undefined][] = f ? [['Built', f.y ? String(f.y) : undefined], ['Lot', f.lot ? `${n(f.lot)} sq ft` : undefined], ['Style', f.st], ['Walls', f.wall === 'Masonry' ? 'Brick or stone' : f.wall === 'Frame + Masonry' ? 'Frame with brick or stone' : f.wall], ['Garage', f.gar && f.gar !== '0 cars' ? f.gar : undefined], ['Basement', f.bs ? `${f.bs}${f.bf === 'Formal Rec Room' ? ', finished' : ''}` : undefined], ['Fireplaces', f.fp ? String(f.fp) : undefined], ['Central air', f.ac ? 'Yes' : undefined]] : [];
    show(false, h('button', { class: 'back', onclick: () => homes() }, 'Back to homes'), h('h2', {}, b.t ?? b.n!), b.t && b.n ? h('p', {}, b.n) : null, h('p', { class: 'small' }, 'Not for sale on this site.'),
      h('dl', {}, ...top.map(([k, val]) => h('div', {}, h('dt', {}, k), h('dd', {}, val)))), more.length ? h('ul', { class: 'near facts' }, ...more.filter((x) => x[1]).map(([k, val]) => h('li', {}, h('span', {}, k), h('span', {}, val!)))) : null,
      h('button', { class: 'btn main', onclick: () => stand(b) }, 'Stand out front'), b.s ? h('h3', {}, 'Recorded sales') : null, b.s ? h('ul', { class: 'near facts' }, ...b.s.map(([d, p]) => h('li', {}, h('span', {}, month(d)), h('span', {}, money(p))))) : null,
      b.k === 'h' ? agentCard(() => embedded ? window.parent.postMessage({ type: 'nino:contact', home: { place: where!.id, index: null, street: b.n ?? '', price: null } }, '*') : openContact(`${b.n ?? 'A home'} (not listed)`, [...seen], [...visited], 'What could a home like this sell for?')) : null,
      h('p', { class: 'note' }, f ? 'Real facts and sales from Cook County Assessor records, which can be out of date. Outline and height from open map data and aerial lidar.' : 'Address from the National Address Database. Outline and height from open map data and aerial lidar.'));
    if (rig.mode === 'fly') circle(b);
  }

  async function openInside(i: number, at = 0, guided = false) {
    if (!place) return; if (!guided) stopTour(); const mine = tourId; $('fade').classList.add('on'); await new Promise((r) => setTimeout(r, 480)); if (!place || mine !== tourId) { $('fade').classList.remove('on'); return; }
    inside = new Interior(place.data.listings[i]!.b * 31 + place.data.id.length, mats, scene.environment, quality); if (ao) { ao.scene = inside.scene; ao.configuration.aoRadius = 0.6; } renderer.toneMappingExposure = 0.95; shadowDirty = 4;
    rig.mode = 'inside'; room(at); setMode('inside'); $('modes').hidden = true; $('rooms').hidden = false; $('rooms').replaceChildren(...inside.stops.map((s, k) => h('button', { 'data-k': k, onclick: () => { if (!cap.hidden) stopTour(); room(k); }, 'aria-pressed': k === at ? 'true' : 'false' }, s.name)));
    const l = listing ?? place.data.listings[i]!;
    show(true, h('button', { class: 'back', onclick: () => { closeInside(); openListing(i); } }, 'Back outside'), h('h2', {}, `${money(l.price)}, ${l.street}`), h('p', { class: 'small' }, 'This is a sample interior, not the inside of this home. With a listing feed connected, the home’s own photos or 3D scan open here.'));
    $('fade').classList.remove('on');
  }
  let roomMove: { x: number; z: number; yaw: number } | null = null;
  function room(k: number) { if (!inside) return; const s = inside.stops[k]!; stop = k; if (!visited.includes(s.name)) visited.push(s.name); const first = rig.cam.position.y > 2 || !inside.scene.userData.entered; inside.scene.userData.entered = true; if (first) { rig.place(s.x, 1.5, s.z); rig.yaw = s.yaw; rig.pitch = -0.08; eye.set(s.x, 0, s.z); } else roomMove = { x: s.x, z: s.z, yaw: s.yaw }; document.querySelectorAll('#rooms button').forEach((b, j) => b.setAttribute('aria-pressed', String(j === stop))); }
  const eye = new THREE.Vector3();
  function closeInside() { if (!inside) return; inside.dispose(); inside = null; roomMove = null; if (ao) { ao.scene = scene; ao.configuration.aoRadius = 1.6; } renderer.toneMappingExposure = 0.74; $('rooms').hidden = true; $('modes').hidden = !place; rig.mode = 'fly'; rig.cam.position.set(rig.target.x, 60, rig.target.z + 40); shadowDirty = 4; setMode('fly'); }

  function nearestTrack(x: number, z: number, main = false) {
    let best: { name: string; cls: string; t: Track; d: number; off: number } | null = null; for (const t of place!.tracks) { if (!t.name || (main && t.t.length < 160)) continue; const n = t.t.nearest(x, z); if (!best || n.off < best.off) best = { ...t, ...n }; } return best;
  }
  function goMode(m: Mode) {
    if (!place) return; stopTour(); const d = place.data, fx = clamp((rig.mode === 'fly' ? rig.target.x : rig.cam.position.x) - d.x, -d.half + 20, d.half - 20), fz = clamp((rig.mode === 'fly' ? rig.target.z : rig.cam.position.z) - d.z, -d.half + 20, d.half - 20);
    if (m === 'fly') { setMode('fly'); void rig.flyTo({ x: fx + d.x, z: fz + d.z, dist: 230, pitch: -0.55 }, 1.8); return; }
    const t = nearestTrack(fx, fz, m === 'drive'); if (!t) return; const p = t.t.sample(t.d), yaw = p.a + Math.PI;
    if (m === 'walk') { setMode('walk'); void rig.walkAt(p.x + d.x + Math.cos(p.a) * 6.6, p.z + d.z - Math.sin(p.a) * 6.6, yaw + 0.12, 0.02, 2); }
    else { const dir = t.t.length - t.d > t.d ? 1 : -1, y2 = dir > 0 ? yaw : p.a; setMode('drive'); const go = { t: t.t, d: t.d, dir, name: t.name }; const sx = p.x + d.x - Math.cos(p.a) * 1.6 * dir, sz = p.z + d.z + Math.sin(p.a) * 1.6 * dir; void rig.walkAt(sx, sz, y2, -0.02, 2).then(() => { if (document.querySelector('#modes [data-m=drive]')?.getAttribute('aria-pressed') === 'true') { rig.mode = 'drive'; drive = go; } }); }
  }
  document.querySelectorAll<HTMLButtonElement>('#modes button').forEach((b) => b.addEventListener('click', () => goMode(b.dataset.m as Mode)));

  // Clicking and pointing
  rig.onTap = (x, y) => {
    $('lightbox').hidden = true; $('light').setAttribute('aria-expanded', 'false'); if (!place || inside || rig.flying) return; const ray = rig.ray(x, y), hit = place.hit(ray), g = rig.ground(x, y), gd = g ? g.distanceTo(ray.o) : 1e9;
    if (hit && hit.t < gd && (rig.mode === 'fly' ? rig.dist < 900 : hit.t < 120)) openHouse(hit.i); else if (rig.mode === 'walk' && g && gd < 90) rig.strollTo(g.x, g.z);
  };
  const tip = $('tip'); let hoverAt = 0;
  rig.onHover = (x, y) => { if (!place || inside || rig.flying || (rig.mode === 'fly' && rig.dist > 700) || performance.now() - hoverAt < 40) { if (!place) tip.hidden = true; return; } hoverAt = performance.now(); const ray = rig.ray(x, y), hit = place.hit(ray), b = hit && hit.t < 700 ? place.data.buildings[hit.i] : null, t = b ? b.t ?? b.n : null; tip.hidden = !t; canvas.classList.toggle('over', !!t); if (t) { tip.textContent = t; tip.style.transform = `translate(${Math.min(x + 14, innerWidth - 230)}px,${y + 16}px)`; } };
  rig.onMove = () => { tip.hidden = true; roomMove = null; }; canvas.addEventListener('pointerleave', () => (tip.hidden = true));

  // Controls
  const lb = $('light'); lb.addEventListener('click', () => { const on = $('lightbox').hidden; $('lightbox').hidden = !on; lb.setAttribute('aria-expanded', String(on)); });
  $<HTMLInputElement>('hour').addEventListener('input', (e) => { hour = +(e.target as HTMLInputElement).value; light(); });
  document.querySelectorAll<HTMLButtonElement>('#season button').forEach((b) => b.addEventListener('click', () => { season = b.dataset.s as Season; document.querySelectorAll('#season button').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); light(); place?.setSeason(season); region.clear(place?.data ?? null, season); }));
  const go = $('go'); for (const [e, on] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['pointerleave', false]] as const) go.addEventListener(e, () => (rig.hold = on));
  const q = $<HTMLInputElement>('q'), hits = $('hits');
  const search = () => { const s = q.value.trim().toLowerCase(); if (!place || s.length < 2) { hits.hidden = true; return; } const found = place.data.buildings.map((b, i) => ({ b, i })).filter(({ b }) => (b.n ?? '').toLowerCase().includes(s) || (b.t ?? '').toLowerCase().includes(s)).slice(0, 7); hits.hidden = false; hits.replaceChildren(...(found.length ? found.map(({ b, i }) => h('li', {}, h('button', { type: 'button', onclick: () => { hits.hidden = true; q.value = ''; q.blur(); if (rig.mode !== 'fly') setMode('fly'); rig.mode = 'fly'; openHouse(i); } }, b.t ?? b.n!))) : [h('li', {}, `No match in ${where!.name}`)])); };
  q.addEventListener('input', search); $('find').addEventListener('submit', (e) => { e.preventDefault(); hits.querySelector('button')?.click(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { stopTour(); hits.hidden = true; $('lightbox').hidden = true; if (inside && place) { const i = place.data.listings.indexOf(listing!); closeInside(); if (i >= 0) openListing(i); } } });

  // Frame loop
  let last = performance.now(), slow = 0, frames = 0, n = 0; const focus = new THREE.Vector3(), lastSun = new THREE.Vector4();
  const frame = (now: number) => {
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; n++; shared.uTime.value += dt;
    if (inside) {
      const k = roomMove; if (k) { const s = 1 - Math.exp(-dt * 2.6); eye.x += (k.x - eye.x) * s; eye.z += (k.z - eye.z) * s; let dy = k.yaw - rig.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); rig.yaw += dy * s; rig.pitch += (-0.08 - rig.pitch) * s; if (Math.hypot(k.x - eye.x, k.z - eye.z) < 0.02 && Math.abs(dy) < 0.01) roomMove = null; }
      if (rig.hold) { eye.x -= Math.sin(rig.yaw) * dt * 1.6; eye.z -= Math.cos(rig.yaw) * dt * 1.6; [eye.x, eye.z] = inside.clampTo(eye.x, eye.z); } rig.place(eye.x, 1.5, eye.z);
    }
    if (drive && place && rig.mode === 'drive') {
      drive.d += dt * 7.5 * drive.dir; if (drive.d < 6 || drive.d > drive.t.length - 6) { drive.dir = drive.d < 6 ? 1 : -1; rig.yaw += Math.PI; }
      const a = drive.t.sample(drive.d - 2 * drive.dir), b = drive.t.sample(drive.d + 5 * drive.dir), p = drive.t.sample(drive.d), dirA = Math.atan2(b.x - a.x, b.z - a.z), old = (drive as { a?: number }).a; let da = old === undefined ? 0 : dirA - old; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) < 1) rig.yaw += da; (drive as { a?: number }).a = dirA;
      rig.place(place.data.x + p.x - Math.cos(dirA) * 1.6, 1.55, place.data.z + p.z + Math.sin(dirA) * 1.6);
    }
    shiftView(); rig.update(dt); const cam = rig.cam, low = cam.position.y < 12;
    if (inside) { if (shadowDirty > 0) { renderer.shadowMap.needsUpdate = true; shadowDirty--; } }
    else {
      place?.update(dt, cam.position, sky.night); if (rig.mode === 'fly' && !rig.flying) focus.copy(rig.target); else { const l = Math.min(400, cam.position.y * 1.3 + 22); focus.set(cam.position.x - Math.sin(rig.yaw) * l, 0, cam.position.z - Math.cos(rig.yaw) * l); }
      const ext = clamp(cam.position.y * 1.5 + 60, 75, 6000), key = lastSun; sky.follow(focus, ext); sky.refresh();
      if (shadowDirty > 0 || Math.hypot(key.x - focus.x, key.y - focus.z) > ext * 0.01 || Math.abs(key.z - ext) > ext * 0.02 || (place && n % (mobile ? 4 : 2) === 0 && ext < 400)) { renderer.shadowMap.needsUpdate = true; shadowDirty--; key.set(focus.x, focus.z, ext, 0); }
      (scene.fog as THREE.FogExp2).density = clamp(0.0011 / (1 + cam.position.y / 45), 0.000016, 0.0011); grass.update(renderer, cam.position, place?.lawn, low && !!place, sky.horizon);
      if (place && low && (n % 12 === 0 || !$('street').textContent) && !$('street').hidden) { const t = nearestTrack(cam.position.x - place.data.x, cam.position.z - place.data.z); if (t) $('street').textContent = t.name; }
    }
    if (composer) composer.render(dt); else renderer.render(inside ? inside.scene : scene, cam);
    const pk = shared.uPeek.value, on = place && picked !== null && !inside && rig.mode === 'fly' && rig.dist < 160; if (on) { const b = place!.data.buildings[picked!]!, [px, pz] = world(b, 0, 2); if (pk.w < 0.02) pk.set(px, 3, pz, pk.w); else { pk.x += (px - pk.x) * 0.1; pk.z += (pz - pk.z) * 0.1; } } pk.w += ((on ? 1 : 0) - pk.w) * Math.min(1, raw * 3);
    movePins();
    // If this device can't keep up, trade sharpness for smoothness
    if (raw < 0.5 && !document.hidden && !params.has('fixed')) { slow += raw; if (++frames === 50) { const avg = slow / frames; if (avg > 0.034 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.82); resize(); } else if (avg > 0.045 && ao?.enabled && composer) { composer = undefined; resize(); } frames = 0; slow = 0; } }
    requestAnimationFrame(frame);
  };

  light(); resize(); onAgent(() => { panel.querySelectorAll('.agent').forEach((o) => o.replaceWith(agentCard(() => contact(listing ?? undefined)))); });
  if (embedded) document.body.classList.add('embedded');
  const route = (first = false) => { const id = location.hash.slice(1), p = info.places.find((x) => x.id === id), t = info.towns.find((x) => x.name.toLowerCase().replace(/ /g, '-') === id); if (p && (first || where !== p)) void goPlace(p, first ? 0.1 : 2.6); else if (t) void goTown(t.name, first ? 0.01 : 2.4); else void goRegion(first ? 0.01 : 2.4); };
  addEventListener('hashchange', () => route()); rig.cam.position.set(300, 13000, 14000); route(true);
  requestAnimationFrame(frame); setTimeout(() => $('load').classList.add('off'), 350);
  if (params.has('test')) Object.assign(window, { app: { rig, openListing, openHouse, tour, album, setTab: (t: 'sale' | 'sold') => { tab = t; homes(); }, openInside, goMode, stand, room, renderer, setHour: (x: number) => { hour = x; light(); }, get place() { return place; } } });
}

start().catch((e) => { console.error(e); $('loadtext').textContent = 'This page needs 3D graphics (WebGL 2), and couldn’t start them here. Try an up-to-date Chrome, Safari, Edge or Firefox.'; $('bar').hidden = true; });
