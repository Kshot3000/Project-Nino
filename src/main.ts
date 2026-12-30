import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';
import { agentCard, embedded, loadAgent, onAgent, openContact, sameSite } from './agent';
import { Rig, type Mode, type Shot } from './camera';
import { $, h } from './dom';
import { Interest } from './interest';
import { describe, matches, readFilter, slug, type Filter, type Home } from './find';
import { read } from '../shared/ask.js';
import { streetView } from './streetview';
import { monthly, story } from './story';
import { clock, dayName, daylight, facing, sunOn } from './world/sun';
import type { Building, Listing, PlaceData, PlaceInfo, Quality, RegionData, Season } from './types';
import { clamp, distance, money, shortMoney, twoStory } from './util';
import { Grass } from './world/grass';
import { roomPicture, Rooms, STOPS } from './world/rooms';
import { makeMaterials, shared } from './world/materials';
import { Place, type Track } from './world/place';
import { loadProps } from './world/props';
import { Region } from './world/region';
import { photosReady } from './world/textures';
import { Sky } from './world/sky';
import { loadTrees } from './world/trees';

const canvas = $<HTMLCanvasElement>('view'), panel = $('panel'), labels = $('labels');
const params = new URLSearchParams(location.search), mobile = params.get('q') === 'low' || (params.get('q') !== 'high' && (matchMedia('(pointer: coarse)').matches || innerWidth < 700));
const quality: Quality = mobile ? { mobile, shadow: 2048, ao: false, grass: 16000, ratio: 1.5, treeNear: 38 } : { mobile, shadow: 4096, ao: true, grass: 60000, ratio: 1.75, treeNear: 72 };

/** The film look: AgX, as cameras roll off bright light, with a little more contrast and colour. */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('color = AgXOutsetMatrix * color;', 'color = pow(max(color, 0.0), vec3(1.22)); color = mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, 1.2);\n\tcolor = AgXOutsetMatrix * color;');

/** One broken pixel would spread over the whole picture in the glow pass, so drop those first. */
const CLEAN = { uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 u;void main(){vec3 c=texture2D(tDiffuse,u).rgb;bvec3 ok=lessThan(abs(c),vec3(1e4));gl_FragColor=vec4(ok.x&&ok.y&&ok.z?clamp(c,0.,40.):vec3(0.),1.);}' };

async function getJSON<T>(path: string, progress?: (f: number) => void, size = 1e6): Promise<T> {
  const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); if (!r.body || !progress) return r.json() as Promise<T>;
  const rd = r.body.getReader(), parts: Uint8Array<ArrayBuffer>[] = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; progress(Math.min(0.98, n / size)); }
  return JSON.parse(await new Blob(parts).text()) as T;
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(devicePixelRatio, quality.ratio); renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), rig = new Rig(canvas), sky = new Sky(renderer, scene, quality.shadow), mats = makeMaterials(), grass = new Grass(quality.grass, mobile ? 8 : 13); scene.add(grass.mesh);

  const bar = $<HTMLProgressElement>('bar'), info = await getJSON<RegionData>('./data/region.json', (f) => (bar.value = f), 1.78e6);
  bar.value = 1; $('loadtext').textContent = 'Placing 76,000 buildings'; await new Promise((r) => setTimeout(r, 30));
  const region = new Region(info, mats, quality); scene.add(region.group);

  void photosReady().then(() => sky.redo());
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
  let outdoors: Rig['collide']; let hour = 16.6, season: Season = 'summer', place: Place | null = null, where: PlaceInfo | null = null, picked: number | null = null, inside: Rooms | null = null, drive: { t: Track; d: number; dir: number; name: string } | null = null, ticket = 0, shots: HTMLCanvasElement[] = [], shadowDirty = 3, listing: Listing | null = null, stop = 0;
  const light = () => { sky.set(hour, season); shared.uSnow.value = season === 'winter' ? 1 : 0; shadowDirty = 3; $('clock').textContent = clock(hour, 5); };
  const setHour = (x: number) => { hour = x; $<HTMLInputElement>('hour').value = String(x); light(); };
  /** Runs the sun from sunrise to sunset, so people can watch the light cross a home. */
  let seasonChanged = () => {}, dayRun = 0; const playDay = (done: () => void) => { const [a, b] = daylight(season), t0 = performance.now(), mine = ++dayRun, back = hour; let last = 0; const go = (t: number) => { if (mine !== dayRun) { done(); return; } const u = (t - t0) / 14000; if (u >= 1) { setHour(back); done(); return; } if (t - last > 50) { last = t; setHour(a + 0.25 + (b - a - 0.5) * Math.max(0, u)); } requestAnimationFrame(go); }; requestAnimationFrame(go); };

  // Labels that stick to places in the world
  interface Pin { el: HTMLElement; p: THREE.Vector3; far: number; near?: number; behind?: boolean }
  let pins: Pin[] = [];
  const setPins = (list: Pin[]) => { labels.replaceChildren(...list.map((p) => p.el)); pins = list; };
  const pin = (cls: string, text: string, x: number, y: number, z: number, far: number, click?: () => void): Pin => ({ el: h(click ? 'button' : 'div', { class: `pin ${cls}`, ...(click ? { onclick: click } : {}) }, h('i', {}, text)), p: new THREE.Vector3(x, y, z), far });
  const v = new THREE.Vector3();
  /** At eye level, a price behind another house would read as a sticker on that house. A few pins are checked each frame. */
  let look = 0; const aim = new THREE.Ray(), behind = () => { const eye = rig.cam.position, low = eye.y < 12 && place && !rig.flying; for (let n = Math.min(3, pins.length); n--;) { const p = pins[look++ % pins.length]!; if (!low) { p.behind = false; continue; } aim.origin.copy(eye); aim.direction.copy(p.p).sub(eye); const d = aim.direction.length(); aim.direction.divideScalar(d); const hit = place!.hit({ o: aim.origin, d: aim.direction }); p.behind = !!hit && hit.t < d; } };
  const movePins = () => { behind(); const w = innerWidth, hh = innerHeight; for (const p of pins) { v.copy(p.p); const d = v.distanceTo(rig.cam.position); v.project(rig.cam); const on = !inside && !p.behind && v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && d < (rig.cam.position.y < 12 ? Math.min(p.far, 210) : p.far) && !(p.near && d < p.near); p.el.style.opacity = on ? '1' : '0'; p.el.style.visibility = on ? 'visible' : 'hidden'; if (on) { p.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * hh).toFixed(1)}px)`; p.el.style.zIndex = String(10000 - Math.min(9999, Math.round(d))); } } };

  let toastTimer = 0; const toast = (t: string) => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => ($('toast').hidden = true), 4200); };
  const show = (strip: boolean, ...kids: (Node | string | null)[]) => { panel.replaceChildren(...kids.filter((x): x is Node | string => x !== null)); panel.classList.toggle('strip', strip); panel.scrollTop = 0; sheet(); };
  const crumbs = (town?: string, spot?: string) => { const sep = () => h('span', {}, '›'); $('crumbs').replaceChildren(town ? h('button', { onclick: () => goRegion() }, 'Towns') : h('b', {}, 'Four towns, Illinois'), ...(town ? [sep(), spot ? h('button', { onclick: () => goTown(town) }, town) : h('b', {}, town)] : []), ...(spot ? [sep(), h('b', {}, spot.replace(` ${town}`, ''))] : [])); };
  const setHash = (id: string) => { if (location.hash.slice(1) === id) return; try { history.replaceState(null, '', id ? `#${id}` : location.pathname + location.search); } catch { /* some embeds don't allow it */ } };
  const hint = (t: string) => ($('hint').textContent = t);

  const setMode = (m: Mode) => {
    $('door').hidden = true;
    document.querySelectorAll<HTMLButtonElement>('#modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m))); $('stick').hidden = !(mobile && (m === 'walk' || m === 'inside')); $('street').hidden = m !== 'walk' && m !== 'drive'; $('real').hidden = m !== 'walk' || document.body.classList.contains('touring');
    document.body.classList.toggle('moving', m === 'walk' || m === 'drive'); sheet();
    if (m !== 'drive') drive = null; $('street').textContent = '';
    hint(m === 'fly' ? 'Drag to move, scroll to zoom, right-drag to turn' : m === 'walk' ? 'Drag to look, click the ground to walk there, or use W A S D' : m === 'drive' ? 'Drag to look around' : 'Drag to look around');
  };
  const town = (n: string) => info.towns.find((t) => t.name === n)!;
  const spots = (n: string) => info.places.filter((p) => p.town === n);
  const leavePlace = () => { ticket++; stopTour(); tab = 'sale'; if (inside) closeInside(); if (place) { place.dispose(); place = null; region.clear(null, season); } where = null; picked = null; listing = null; $('modes').hidden = true; $('hits').hidden = true; setMode('fly'); outdoors = rig.collide = undefined; shadowDirty = 3; };
  const fit = () => (innerWidth < 820 ? 1.75 : 1);

  function goRegion(time = 2.4) {
    leavePlace(); crumbs(); setHash(''); rig.bounds = { x: 0, z: 0, half: 9000, min: 700, max: 30000 };
    setPins(info.towns.map((t) => pin('town', t.name, t.x, 60, t.z, 1e6, () => goTown(t.name))));
    show(false, h('h2', {}, 'Pick a town'), findButton(), h('div', { class: 'rows' }, ...info.towns.map((t) => h('button', { onclick: () => goTown(t.name) }, h('b', {}, t.name), h('span', {}, `${t.homes.toLocaleString('en-US')} buildings, ${spots(t.name).length === 1 ? '1 neighborhood' : `${spots(t.name).length} neighborhoods`} to walk`)))));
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
      const [data, trees, detail] = await Promise.all([getJSON<PlaceData>(`./data/${p.id}.json`), models, props, photosReady(), rig.flyTo({ x: p.x, z: p.z, dist: 1500, yaw: 0.35, pitch: -0.75 }, time)]); if (mine !== ticket) return;
      await new Promise((r) => setTimeout(r, 40)); place = new Place(data, mats, quality, ['Palatine', 'Arlington Heights', 'Mount Prospect'].includes(p.town), trees, detail); place.setSeason(season); scene.add(place.group); region.clear(data, season); grass.reset();
      const pl = place; outdoors = rig.collide = (x, z) => { const [a, b] = pl.pushOut(x - data.x, z - data.z); return [a + data.x, b + data.z]; };
      $('modes').hidden = false; photograph(pl); homes(); placePins(); shadowDirty = 3;
      await rig.flyTo({ x: p.x, z: p.z + 40, dist: 520 * (innerWidth < 820 ? 1.2 : 1), yaw: 0.35, pitch: -0.56 }, 2.2); if (mine === ticket) openLink();
    } catch (e) { console.error(e); if (mine === ticket) show(false, h('h2', {}, p.name), h('p', {}, 'This neighborhood didn’t load. Check your connection and try again.'), h('button', { class: 'btn main', onclick: () => void goPlace(p) }, 'Try again')); }
  }

  /** Links can open one home (?home=2) or look up an address (?find=100 main), once. */
  let linked = false; const openLink = () => {
    if (linked || !place) return; linked = true; const want = params.get('film'); if (want) { void film(want, (params.get('sold') ?? '').split('|').filter(Boolean)); return; } const n = params.get('home'), s = (params.get('find') ?? '').trim().toLowerCase();
    if (n !== null && place.data.listings[+n]) openListing(+n);
    else if (s) { const i = place.data.buildings.findIndex((b) => (b.n ?? '').toLowerCase().includes(s) || (b.t ?? '').toLowerCase().includes(s)); if (i >= 0) openHouse(i); else toast(`No match for “${params.get('find')!.trim()}” in ${where!.name}`); }
  };

  const world = (b: Building, u: number, w: number): [number, number] => { const c = Math.cos(b.r), s = Math.sin(b.r); return [place!.data.x + b.x + u * c + w * s, place!.data.z + b.z - u * s + w * c]; };
  const front = (b: Building) => (b.w ? Math.max(...b.w.map((r) => r[3])) : 10);

  /** Of a few places to stand, the one where trees hide the least of the house. */
  const bestSpot = (p: Place, b: Building, tx: number, tz: number, outs: number[], sides: number[]): [number, number] => {
    let best: [number, number] = [tx, tz], score = -1e9; const f = front(b); for (const o of outs) for (const u of sides) { const s = world(b, u, f + o), v = Math.min(1.5, p.clearance(s[0], s[1], tx, tz)) - Math.abs(u) * 0.02 - outs.indexOf(o) * 0.12; if (v > score) { score = v; best = s; } } return best;
  };

  /** Where every spot has leaves in the way, a picture leaves out the ones between it and the house. */
  const parting = (p: Place, x: number, z: number, tx: number, tz: number) => shared.uPeek.value.set(tx, 3, tz, p.clearance(x, z, tx, tz) < 0.4 ? 1 : 0);

  /** Take a small picture of each home for its card, from the street in front of it. */
  function photograph(p: Place) {
    const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 3000), W = mobile ? 380 : 640, H = Math.round((W * 9) / 16), size = renderer.getSize(new THREE.Vector2()); shots = [];
    scene.updateMatrixWorld(); sky.refresh(); renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    for (const l of p.data.listings) {
      const b = p.data.buildings[l.b]!, f = front(b), [tx, tz] = world(b, 0, f - 3), [x, z] = bestSpot(p, b, tx, tz, [15, 18, 12, 10], [6, -6, 9, -9, 2, -2, 12, -12, 15, -15]); cam.position.set(x, 3.4, z); cam.lookAt(tx, 2.5, tz); cam.updateMatrixWorld(); parting(p, x, z, tx, tz); p.update(0, cam.position, sky.night); sky.follow(new THREE.Vector3(tx, 0, tz), 45); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam);
      const c = h('canvas', { width: W, height: H, role: 'img', 'aria-label': `3D view of the home on ${l.street}` }) as HTMLCanvasElement; c.getContext('2d')!.drawImage(canvas, 0, 0, W, H); shots.push(c);
    }
    shared.uPeek.value.w = 0; renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); shadowDirty = 3;
  }
  const shot = (i: number) => { const o = shots[i]; if (!o) return h('canvas'); const c = h('canvas', { width: o.width, height: o.height, role: 'img', 'aria-label': o.getAttribute('aria-label') ?? '' }) as HTMLCanvasElement; c.getContext('2d')!.drawImage(o, 0, 0); return c; };
  const facts = (l: Listing) => `${l.beds} bd, ${l.baths} ba, ${l.sqft.toLocaleString('en-US')} sq ft`;

  function placePins() {
    if (!place) return; const d = place.data;
    setPins([...d.listings.map((l, i) => { const b = d.buildings[l.b]!, [x, z] = world(b, 0, 0), p = pin('sale', shortMoney(l.price), x, b.h + 3, z, 1500, () => openListing(i)); p.near = 13; if (picked === l.b) p.el.classList.add('on'); return p; }), ...d.labels.map(([n, , x, z]) => { const p = pin('info', n, d.x + x, 14, d.z + z, 1100); p.near = 60; return p; })]);
  }
  let tab: 'sale' | 'sold' = 'sale'; const interest = new Interest(); let touched = 0;
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const) addEventListener(e, () => (touched = performance.now()), { passive: true });
  setInterval(() => { if (!document.hidden && performance.now() - touched < 60000) interest.tick(1); }, 1000);
  /** In a realtor's site, their page opens its own form. The message holds only the sample home, nothing about the visitor. */
  const contact = (l?: Listing) => embedded ? window.parent.postMessage({ type: 'nino:contact', home: l ? { place: where!.id, index: place!.data.listings.indexOf(l), street: l.street, price: l.price } : null, activity: sameSite ? interest.lines() : [] }, '*') : openContact(l ? `${money(l.price)}, ${l.street}, ${where!.name} (sample listing)` : where ? `Homes in ${where.name}` : 'A home in the Palatine area', interest.lines());
  const month = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  /** Homes the county has a recent sale for, newest first. */
  const sold = () => { const list = place!.data.buildings.flatMap((b, i) => (b.s && b.n ? [{ b, i, date: b.s[0]![0], price: b.s[0]![1] }] : [])).sort((a, b) => (a.date < b.date ? 1 : -1)), from = list[0] ? `${+list[0].date.slice(0, 4) - 1}${list[0].date.slice(4)}` : ''; return list.filter((x) => x.date >= from); };
  function homes() { interest.leave();
    stopTour(); picked = null; listing = null; const w = where!, recent = sold(), tabs = h('div', { class: 'seg tabs', role: 'group', 'aria-label': 'Which homes' }, ...([['sale', 'For sale'], ['sold', 'Recently sold']] as const).map(([k, n]) => h('button', { 'aria-pressed': String(tab === k), onclick: () => { tab = k; homes(); } }, n)));
    if (tab === 'sold') {
      const prices = recent.map((x) => x.price).sort((a, b) => a - b), mid = prices.length ? (prices[(prices.length - 1) >> 1]! + prices[prices.length >> 1]!) / 2 : 0;
      setPins(recent.slice(0, 40).map((x) => { const [px, pz] = world(x.b, 0, 0), p = pin('sale sold', shortMoney(x.price), px, x.b.h + 3, pz, 1100, () => openHouse(x.i)); p.near = 13; return p; }));
      show(false, h('h2', {}, w.name), tabs, mid ? h('p', {}, h('b', { class: 'big' }, money(Math.round(mid / 1000) * 1000)), ` is the middle price of ${recent.length} recorded sales in the latest 12 months.`) : h('p', {}, 'No recent sales on record here.'),
        h('div', { class: 'rows' }, ...recent.slice(0, 40).map((x) => h('button', { onclick: () => openHouse(x.i) }, h('b', {}, money(x.price)), h('span', {}, `${x.b.n}, ${month(x.date)}`)))), h('p', { class: 'note' }, 'Real sales from the Cook County Assessor. Records run a few months behind, and family transfers may still be included.')); return;
    }
    placePins();
    show(true, h('h2', {}, w.name), h('p', { class: 'small blurb' }, w.blurb), tabs, h('div', { class: 'cards' }, ...place!.data.listings.map((l, i) => h('button', { class: 'card', onclick: () => openListing(i) }, shot(i), h('div', {}, h('b', {}, money(l.price)), h('span', {}, l.street), h('span', {}, facts(l)))))), findButton(), agentCard(() => contact()), h('p', { class: 'note' }, 'Sample listings with invented prices. Streets, outlines and heights of homes are real; colors, windows and trees are generated.'));
  }
  const nearList = (l: Listing) => h('ul', { class: 'near' }, ...l.near.map(([k, n, m]) => h('li', {}, h('span', {}, h('em', {}, `Nearest ${k === 'Metra station' ? k : k.toLowerCase()}`), n), h('span', {}, distance(m)))));

  function payment(price: number) {
    const out = h('b', { class: 'big' }), down = h('input', { type: 'range', min: 0, max: 60, step: 5, value: 20, 'aria-label': 'Down payment percent' }) as HTMLInputElement, rate = h('input', { type: 'number', min: 0, max: 20, step: 0.125, value: 6.5, inputmode: 'decimal' }) as HTMLInputElement, dv = h('output');
    const run = () => { out.textContent = money(Math.round(monthly(price, +down.value, clamp(+rate.value || 0, 0, 20), 30))); dv.textContent = `${down.value}%, ${money(Math.round((price * +down.value) / 100))}`; }; down.addEventListener('input', run); rate.addEventListener('input', run); run();
    return h('details', { class: 'pay' }, h('summary', {}, 'Estimate the monthly payment'), h('p', {}, out, ' a month'), h('label', {}, h('span', {}, 'Down payment'), dv), down, h('label', {}, h('span', {}, 'Interest rate, %'), rate), h('p', { class: 'note' }, 'Loan payment on a 30-year fixed loan. Property tax, insurance and dues are extra. Use the rate your lender gives you.'));
  }

  /** Opens Google Street View in a new tab, facing the house. Only for homes a visitor looks up, never beside a pretend price. */
  const realStreet = (b: Building) => { const [x, z] = path(b).street, [hx, hz] = world(b, 0, 0); return h('p', { class: 'small' }, h('a', { href: streetView(x, z, hx - x, hz - z), target: '_blank', rel: 'noopener' }, 'See the real street'), ' in Google Street View.'); };

  /** When direct sun reaches the front and back of a home, for each season. */
  function sunlight(b: Building): HTMLElement {
    const box = h('section', { class: 'sun' }), x = Math.sin(b.r), z = Math.cos(b.r); let playing = false;
    const draw = () => {
      const [rise, set] = daylight(season), spans = (sx: number, sz: number) => sunOn(season, sx, sz), row = (name: string, sx: number, sz: number) => { const got = spans(sx, sz), pct = (t: number) => ((t - rise) / (set - rise)) * 100; return h('div', { class: 'sunrow' }, h('b', {}, `${name}, facing ${facing(sx, sz)}`), h('span', {}, got.length ? got.map(([p, q]) => `${clock(p, 5)} to ${clock(q, 5)}`).join(' and ') : 'No direct sun'), h('i', { 'aria-hidden': 'true' }, ...got.map(([p, q]) => { const s = h('i', {}); s.style.left = `${pct(p)}%`; s.style.width = `${pct(q) - pct(p)}%`; return s; }))); };
      box.replaceChildren(h('h3', {}, 'Direct sun'), h('div', { class: 'seg', role: 'group', 'aria-label': 'Season' }, ...(['summer', 'fall', 'winter'] as const).map((k) => h('button', { 'aria-pressed': String(k === season), onclick: () => { playing = false; setSeason(k); } }, k[0]!.toUpperCase() + k.slice(1)))),
        row('Front', x, z), row('Back', -x, -z), h('button', { class: 'btn', onclick: () => { if (playing) { dayRun++; return; } playing = true; draw(); playDay(() => { playing = false; draw(); }); } }, playing ? 'Stop' : 'Watch a full day of sun'),
        h('p', { class: 'small' }, `${dayName(season)}: sunrise ${clock(rise)}, sunset ${clock(set)}. Trees and nearby homes aren’t counted in these times.`));
    }; draw(); seasonChanged = () => { if (box.isConnected) draw(); }; return box;
  }

  // While walking, the link follows the visitor: it is worked out at the moment they press it
  const real = $<HTMLAnchorElement>('real'), aimReal = () => { const p = rig.cam.position; real.href = streetView(p.x, p.z, -Math.sin(rig.yaw), -Math.cos(rig.yaw)); }; for (const e of ['pointerdown', 'focus', 'pointerenter'] as const) real.addEventListener(e, aimReal);

  function openListing(i: number) {
    if (!place) return; stopTour(); if (inside) closeInside(); listing = place.data.listings[i]!; const l = listing, b = place.data.buildings[l.b]!, st = story(l, b); picked = l.b; placePins(); setMode('fly'); interest.open(`${money(l.price)}, ${l.street}`);
    const thumbs = h('div', { class: 'thumbs' }, ...STOPS.map((o, k) => h('button', { onclick: () => void openInside(i, k) }, h('img', { src: roomPicture(o, twoStory(b)), alt: '', loading: 'lazy' }), h('span', {}, o.name))));
    show(false, h('div', { class: 'hero' }, shot(i), h('span', { class: 'sample' }, 'Sample listing')), h('button', { class: 'back', onclick: () => { homes(); } }, 'Back to homes'), h('p', { class: 'price' }, money(l.price)), h('h3', {}, l.street),
      h('dl', {}, ...([['Beds', l.beds], ['Baths', l.baths], ['Sq ft', l.sqft.toLocaleString('en-US')]] as const).map(([k, val]) => h('div', {}, h('dt', {}, k), h('dd', {}, String(val))))),
      h('button', { class: 'btn main', onclick: () => void tour(i) }, 'Take the tour'), h('div', { class: 'two' }, h('button', { class: 'btn', onclick: () => stand(b) }, 'Stand out front'), h('button', { class: 'btn', onclick: () => void openInside(i) }, 'Step inside')),
      thumbs, h('h3', {}, st.headline), h('p', {}, st.text), h('ul', { class: 'tags' }, ...st.features.map((f) => h('li', {}, f))), h('p', {}, h('b', {}, 'Open house: '), st.openHouse),
      sunlight(b), payment(l.price), h('h3', {}, 'Close by, in a straight line'), nearList(l), agentCard(() => contact(l)), h('p', { class: 'note' }, 'The price, rooms, description and open house are invented for this demo. This home is not for sale.'));
    circle(b);
  }

  /** The front walk, from the sidewalk to the door. */
  const path = (b: Building) => { const [u, w] = b.d ?? [0, front(b)]; return { street: world(b, u, w + 13), step: world(b, u, w + 1.7), yaw: b.r }; };
  /** Lands on the sidewalk, looks at the house, then walks up to the front door. */
  async function approach(b: Building): Promise<boolean> {
    const p = path(b), mine = tourId, touring = !cap.hidden; setMode('walk'); document.body.classList.toggle('touring', touring); await rig.walkAt(p.street[0], p.street[1], p.yaw, 0.03, 3.2); if (mine !== tourId) return false;
    await new Promise((r) => setTimeout(r, params.has('test') ? 100 : 1300)); return mine === tourId && rig.guide([p.step], p.yaw, 1.45);
  }
  // The guided tour: around the house, up to the front, then room by room
  let tourId = 0; const cap = $('cap');
  const stopTour = () => { tourId++; cap.hidden = true; document.body.classList.remove('touring'); };
  async function tour(i: number) {
    if (!place) return; stopTour(); const mine = ++tourId, l = place.data.listings[i]!, b = place.data.buildings[l.b]!, st = story(l, b), [hx, hz] = world(b, 0, 2), wide = innerWidth < 820 ? 1.35 : 1, fast = params.has('test');
    const wait = (s: number) => new Promise((r) => setTimeout(r, fast ? 300 : s * 1000)), say = (t: string, sub: string) => { cap.replaceChildren(h('b', {}, t), h('span', {}, sub), h('button', { onclick: () => openListing(i) }, 'End tour')); cap.hidden = false; }, over = () => mine !== tourId;
    document.body.classList.add('touring'); sheet();
    picked = l.b; say(`${money(l.price)} on ${l.street}`, facts(l)); for (const [a, d, p] of [[0.9, 60, -0.5], [-0.7, 44, -0.34]] as const) { await rig.flyTo({ x: hx, z: hz, dist: d * wide, yaw: b.r + a, pitch: p }, 3.6); if (over()) return; }
    const near = [...l.near].sort((x, y) => x[2] - y[2])[0]; say(st.headline, near ? `${near[1]} is ${distance(near[2])} away` : l.street); if (!(await approach(b)) || over()) return;
    say('Come on in', 'A sample interior, not the inside of this home');
    for (let k = 0; k < STOPS.length; k++) { if (k) say(STOPS[k]!.name, STOPS[k]!.line); if (!(k ? await room(k) : await openInside(i, 0, true)) && !over() && inside) { stopTour(); return; } if (over() || !inside) return; say(STOPS[k]!.name, STOPS[k]!.line); await wait(k ? 4.5 : 1.6); if (over()) return; }
    if (over()) return; interest.toured(); openListing(i); toast('That’s the tour. Look around on your own, or contact the agent.');
  }
  const circle = (b: Building) => {
    const [x, z] = world(b, 0, 2), dist = innerWidth < 820 ? 62 : 46; let yaw = b.r + 0.5, top = -1e9; for (const d of [0.5, -0.5, 0.25, -0.25, 0.75, -0.75, 0, 1, -1]) { const a = b.r + d, v = Math.min(2, place!.clearance(x + Math.sin(a) * dist * 0.8, z + Math.cos(a) * dist * 0.8, x, z)) - Math.abs(Math.abs(d) - 0.5) * 0.8; if (v > top) { top = v; yaw = a; } }
    void rig.flyTo({ x, z, dist, yaw, pitch: -0.42 }, 2);
  };
  function stand(b: Building) { const f = front(b), [x, z] = world(b, 2, f + 13), [px, pz] = rig.collide ? rig.collide(x, z) : [x, z]; setMode('walk'); void rig.walkAt(px, pz, b.r + 0.12, 0.06, 1.8); }
  /** Standing at the door of a sample home offers a way in. */
  const door = $('door'); let doorOf = -1; door.addEventListener('click', () => { if (doorOf < 0 || !place) return; listing = place.data.listings[doorOf]!; picked = listing.b; void openInside(doorOf); });
  const atDoor = () => { let at = -1; if (place && rig.mode === 'walk' && !rig.flying && cap.hidden) at = place.data.listings.findIndex((l) => { const [x, z] = path(place!.data.buildings[l.b]!).step; return Math.hypot(x - rig.cam.position.x, z - rig.cam.position.z) < 5; }); doorOf = at; door.hidden = at < 0; 
    // A sample home borrows someone's real house, so the link to the real street stays away from it
    const eye = rig.cam.position; $('real').hidden = rig.mode !== 'walk' || !cap.hidden || !place || place.data.listings.some((l) => { const b = place!.data.buildings[l.b]!; return Math.hypot(b.x + place!.data.x - eye.x, b.z + place!.data.z - eye.z) < 45; }); };

  function openHouse(i: number) {
    if (!place) return; const li = place.data.listings.findIndex((l) => l.b === i); if (li >= 0) return openListing(li);
    const b = place.data.buildings[i]!; if (!b.n && !b.t) return; stopTour(); picked = i; listing = null; const f = b.f, n = (x: number) => x.toLocaleString('en-US');
    if (tab === 'sale') placePins();
    const top: [string, string][] = f ? [['Beds', f.bd ? String(f.bd) : '–'], ['Baths', f.ba ? String(f.ba + (f.hb ?? 0) * 0.5) : '–'], ['Sq ft', f.sf ? n(f.sf) : '–']] : [['Footprint', `${n(Math.round((b.a * 10.764) / 10) * 10)} sq ft`], ['Height', `${Math.round(b.h * 3.281)} ft`]];
    const more: [string, string | undefined][] = f ? [['Built', f.y ? String(f.y) : undefined], ['Lot', f.lot ? `${n(f.lot)} sq ft` : undefined], ['Style', f.st], ['Walls', f.wall === 'Masonry' ? 'Brick or stone' : f.wall === 'Frame + Masonry' ? 'Frame with brick or stone' : f.wall], ['Garage', f.gar && f.gar !== '0 cars' ? f.gar.replace(/^1 cars/, '1 car') : undefined], ['Basement', f.bs ? `${f.bs}${f.bf === 'Formal Rec Room' ? ', finished' : ''}` : undefined], ['Fireplaces', f.fp ? String(f.fp) : undefined], ['Central air', f.ac ? 'Yes' : undefined]] : [];
    show(false, h('button', { class: 'back', onclick: () => homes() }, 'Back to homes'), h('h2', {}, b.t ?? b.n!), b.t && b.n ? h('p', {}, b.n) : null, h('p', { class: 'small' }, 'Not for sale on this site.'),
      h('dl', {}, ...top.map(([k, val]) => h('div', {}, h('dt', {}, k), h('dd', {}, val)))), more.length ? h('ul', { class: 'near facts' }, ...more.filter((x) => x[1]).map(([k, val]) => h('li', {}, h('span', {}, k), h('span', {}, val!)))) : null,
      h('button', { class: 'btn main', onclick: () => stand(b) }, 'Stand out front'), realStreet(b), b.s ? h('h3', {}, 'Recorded sales') : null, b.s ? h('ul', { class: 'near facts' }, ...b.s.map(([d, p]) => h('li', {}, h('span', {}, month(d)), h('span', {}, money(p))))) : null,
      b.k === 'h' ? sunlight(b) : null, b.k === 'h' ? agentCard(() => embedded ? window.parent.postMessage({ type: 'nino:contact', home: { place: where!.id, index: null, street: b.n ?? '', price: null }, activity: sameSite ? interest.lines() : [] }, '*') : openContact(`${b.n ?? 'A home'} (not listed)`, interest.lines(), 'What could a home like this sell for?')) : null,
      h('p', { class: 'note' }, f ? 'Real facts and sales from Cook County Assessor records, which can be out of date. Outline and height from open map data and aerial lidar.' : 'Address from the National Address Database. Outline and height from open map data and aerial lidar.'));
    if (rig.mode === 'fly') circle(b);
  }

  async function openInside(i: number, at = 0, guided = false): Promise<boolean> {
    if (!place) return false; if (!guided) stopTour(); const mine = tourId; $('fade').classList.add('on'); await new Promise((r) => setTimeout(r, 480)); if (!place || mine !== tourId) { $('fade').classList.remove('on'); return false; }
    const opened = place.data.listings[i]!; interest.open(`${money(opened.price)}, ${opened.street}`);
    const rooms = new Rooms(mobile, twoStory(place.data.buildings[place.data.listings[i]!.b]!)); inside = rooms; rig.land(); rig.mode = 'inside'; rig.pace = 1.15; setMode('inside'); $('modes').hidden = true; $('rooms').hidden = false; $('rooms').replaceChildren(...STOPS.map((s, k) => h('button', { onclick: () => { if (!cap.hidden) stopTour(); void room(k); } }, s.name)));
    const l = listing ?? place.data.listings[i]!;
    show(true, h('button', { class: 'back', onclick: () => { closeInside(); openListing(i); } }, 'Back outside'), h('h2', {}, `${money(l.price)}, ${l.street}`), h('p', { class: 'small' }, 'This is a sample interior, not the inside of this home. With a listing feed connected, the home’s own photos or 3D scan open here.'));
    const ok = await room(at, true); if (inside === rooms || !inside) $('fade').classList.remove('on'); return ok;
  }
  /** Walks to a stop through the home, or fades to a room that isn't joined up yet. */
  async function room(k: number, dark = false): Promise<boolean> {
    const set = inside; if (!set) return false; stop = k; pressRoom(); const walk = !dark && set.reachable(k);
    if (!walk && !dark) { $('fade').classList.add('on'); await new Promise((r) => setTimeout(r, 430)); if (inside !== set || stop !== k) return false; }
    try {
      if (walk) { const way = set.walkTo(k); if (way) { return await rig.guide(way.points, way.yaw); } }
      const p = await set.go(k); if (!p || inside !== set || stop !== k) return false; interest.room(STOPS[k]!.name); rig.stand(p.x, p.z, p.floor, p.yaw, p.pitch); rig.collide = (x, z) => set.hold(x, z);
    } catch (e) { console.error(e); toast('That room didn’t load. Check your connection and try again.'); }
    if (!dark) $('fade').classList.remove('on'); return true;
  }
  const pressRoom = () => { const bar = $('rooms'); bar.querySelectorAll('button').forEach((b, j) => { b.setAttribute('aria-pressed', String(j === stop)); if (j === stop) bar.scrollTo({ left: b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }); };
  /** Out of the front door and onto the step, facing the street. */
  async function stepOut() {
    const b = picked !== null && place ? place.data.buildings[picked] : undefined; if (!inside || !b) return; $('fade').classList.add('on'); const set = inside; await new Promise((r) => setTimeout(r, 430)); if (inside !== set) return;
    closeInside(); setMode('walk'); const p = path(b); rig.mode = 'walk'; rig.stand(p.step[0], p.step[1], 0, b.r + Math.PI, 0); $('fade').classList.remove('on');
  }
  function closeInside() { if (!inside) return; inside.dispose(); inside = null; rig.endGuide(); rig.pace = 1.5; rig.collide = outdoors; $('rooms').hidden = true; $('modes').hidden = !place; rig.mode = 'fly'; rig.cam.position.set(rig.target.x, 60, rig.target.z + 40); shadowDirty = 4; setMode('fly'); }

  // The film for a listing pitch: over the town, down and around one home, to the street, and up to what sold nearby
  const plain = (a: string) => a.toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ').trim(), tell = (m: object) => { if (window.parent !== window) window.parent.postMessage(m, '*'); };
  const byAddress = (a: string) => place!.data.buildings.findIndex((b) => b.n && plain(b.n) === plain(a));
  let filmId = 0;
  async function film(address: string, sales: string[]) {
    const mine = ++filmId;
    if (!place || !where) return; const i = byAddress(address), body = document.body.classList; if (i < 0) { body.remove('filming'); tell({ type: 'nino:film', state: 'missing' }); return; }
    stopTour(); if (inside) closeInside(); const b = place.data.buildings[i]!, [x, z] = world(b, 0, 1), [sx3, sz3] = path(b).street, back = Math.hypot(sx3 - x, sz3 - z), t = where, a = b.r, turn = a - Math.PI * 2; picked = i; listing = null; setMode('fly'); show(false); setPins([]); body.add('filming');
    tell({ type: 'nino:still', image: still(b) }); tell({ type: 'nino:film', state: 'playing' }); const near = (d: number) => (innerWidth < innerHeight ? d * 1.5 : d);
    const street: Shot = { t: 19.4, x: x + (sx3 - x) * 0.1, y: 1.65, z: z + (sz3 - z) * 0.1, dist: near(back * 1.35), yaw: turn, pitch: -0.02 }, still3 = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => { if (rig.filming && !still3) soldPins(sales); }, 22600), finished = await rig.play(still3 ? [{ ...street, t: 0 }, { ...street, t: 0.1 }] : [
      { t: 0, x: t.x, y: 0, z: t.z, dist: 2900, yaw: a + 2.5, pitch: -0.72 }, { t: 4.6, x: t.x * 0.4 + x * 0.6, y: 0, z: t.z * 0.4 + z * 0.6, dist: 760, yaw: a + 1.8, pitch: -0.56 },
      { t: 8.2, x, y: 2, z, dist: near(66), yaw: a + 1.05, pitch: -0.42 }, { t: 11.6, x, y: 2, z, dist: near(48), yaw: a - 1.6, pitch: -0.36 }, { t: 15.4, x, y: 2, z, dist: near(46), yaw: a - 4.6, pitch: -0.32 }, street, { ...street, t: 21.4 },
      { t: 26, x, y: 0, z, dist: near(340), yaw: turn + 0.35, pitch: -0.72 }]);
    clearTimeout(timer); if (mine !== filmId) return; soldPins(sales); if (!finished) body.remove('filming'); tell({ type: 'nino:film', state: 'ended' });
  }
  const soldPins = (list: string[]) => setPins(list.flatMap((s) => { const i = byAddress(s), b = i < 0 ? undefined : place!.data.buildings[i]!; if (!b?.s) return []; const [x, z] = world(b, 0, 0); return [pin('sale sold', shortMoney(b.s[0]![1]), x, b.h + 3, z, 1600, () => { document.body.classList.remove('filming'); openHouse(i); })]; }));
  /** A picture of the front of a house, large enough to print. */
  function still(b: Building): string {
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.3, 3000), W = 1600, H = 900, size = renderer.getSize(new THREE.Vector2()), f = front(b), [tx, tz] = world(b, 0, f - 2), [cx, cz] = bestSpot(place!, b, tx, tz, [16, 19, 13, 11], [5, -5, 8, -8, 2, -2, 11, -11, 14, -14]), peek = shared.uPeek.value, was = peek.clone();
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); cam.position.set(cx, 3, cz); cam.lookAt(tx, 2.6, tz); cam.updateMatrixWorld(); place!.sharp(true); place!.update(0, cam.position, sky.night); sky.follow(new THREE.Vector3(tx, 0, tz), 45); sky.refresh(); parting(place!, cx, cz, tx, tz); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam);
    const c = h('canvas', { width: W, height: H }) as HTMLCanvasElement; c.getContext('2d')!.drawImage(canvas, 0, 0); place!.sharp(false); peek.copy(was); renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); shadowDirty = 3; return c.toDataURL('image/jpeg', 0.86);
  }

  // Search every sample home and fly from match to match
  let homesList: Home[] = [], found: Home[] = [], foundAt = 0, asked: Filter = {}; const everyHome = async () => (homesList.length ? homesList : (homesList = await getJSON<Home[]>('./data/homes.json')));
  async function visit(n: number): Promise<boolean> {
    const m = found[(n + found.length) % found.length]; if (!m) return false; foundAt = found.indexOf(m);
    if (where?.id !== m.place || !place) { linked = true; await goPlace(info.places.find((p) => p.id === m.place)!, 2.2); } if (!place || where?.id !== m.place) return false; openListing(m.i); return true;
  }
  const stepper = () => { const bar = $('steps'), text = found.length && listing && !inside ? `Match ${foundAt + 1} of ${found.length}` : ''; if (bar.dataset.t === text) return; bar.dataset.t = text; bar.hidden = !text; bar.replaceChildren(h('button', { 'aria-label': 'Previous match', onclick: () => void visit(foundAt - 1) }, '‹'), h('span', {}, text), h('button', { 'aria-label': 'Next match', onclick: () => void visit(foundAt + 1) }, '›')); };
  async function seek(f: Filter): Promise<number> { asked = f; interest.search(describe(f)); found = matches(await everyHome(), f); foundAt = 0; if (found.length) await visit(0); return found.length; }
  function searchPanel() {
    stopTour(); listing = null; const f: Filter = { ...asked }, count = h('button', { class: 'btn main', onclick: () => void seek(f) }) as HTMLButtonElement;
    const tally = () => void everyHome().then((all) => { const n = matches(all, f).length; count.textContent = n ? (n === 1 ? 'Fly to the match' : `Fly to ${n} homes`) : 'No matches'; count.disabled = !n; }); tally();
    const chips = (label: string, key: 'beds' | 'max' | 'near' | 'where', opts: [string, string | number | undefined][]) => { const row = h('div', { class: 'chips', role: 'group', 'aria-label': label }, ...opts.map(([n, val]) => { const b = h('button', { 'aria-pressed': String(f[key] === val), onclick: () => { (f as Record<string, unknown>)[key] = val; row.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b))); tally(); } }, n); return b; })); return h('section', {}, h('h3', {}, label), row); };
    show(false, h('h2', {}, 'Find a home'), chips('Bedrooms', 'beds', [['Any', undefined], ['2+', 2], ['3+', 3], ['4+', 4], ['5+', 5]]), chips('Price up to', 'max', [['Any', undefined], ['$350K', 350000], ['$450K', 450000], ['$600K', 600000], ['$800K', 800000]]), chips('Where', 'where', [['Anywhere', undefined], ...info.towns.map((t) => [t.name, slug(t.name)] as [string, string])]), chips('Close to', 'near', [['Anything', undefined], ['The train', 'train']]),
      count, h('button', { class: 'back', onclick: () => { found = []; if (place) homes(); else void goRegion(); } }, 'Back'), h('p', { class: 'note' }, 'Sample homes. Close to the train means under 0.75 miles in a straight line.'));
  }
  const findButton = () => h('button', { class: 'btn', onclick: () => searchPanel() }, 'Find a home');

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
    $('lightbox').hidden = true; $('light').setAttribute('aria-expanded', 'false'); if (inside) { const { o, d } = rig.ray(x, y); if (d.y > -0.05) return; const t = (rig.floor - o.y) / d.y, gx = o.x + d.x * t, gz = o.z + d.z * t, way = inside.walkNear(gx, gz); if (way) void rig.guide(way); else { const [hx, hz] = inside.hold(gx, gz); rig.strollTo(hx, hz); } return; } if (!place || rig.flying) return; const ray = rig.ray(x, y), hit = place.hit(ray), g = rig.ground(x, y), gd = g ? g.distanceTo(ray.o) : 1e9;
    if (hit && hit.t < gd && (rig.mode === 'fly' ? rig.dist < 900 : hit.t < 120)) openHouse(hit.i); else if (rig.mode === 'walk' && g && gd < 90) rig.strollTo(g.x, g.z);
  };
  const tip = $('tip'); let hoverAt = 0;
  rig.onHover = (x, y) => { if (!place || inside || rig.flying || (rig.mode === 'fly' && rig.dist > 700) || performance.now() - hoverAt < 40) { if (!place) tip.hidden = true; return; } hoverAt = performance.now(); const ray = rig.ray(x, y), hit = place.hit(ray), b = hit && hit.t < 700 ? place.data.buildings[hit.i] : null, t = b ? b.t ?? b.n : null; tip.hidden = !t; canvas.classList.toggle('over', !!t); if (t) { tip.textContent = t; tip.style.transform = `translate(${Math.min(x + 14, innerWidth - 230)}px,${y + 16}px)`; } };
  rig.onMove = () => { tip.hidden = true; }; canvas.addEventListener('pointerleave', () => (tip.hidden = true));

  // Controls
  const lb = $('light'); lb.addEventListener('click', () => { const on = $('lightbox').hidden; $('lightbox').hidden = !on; lb.setAttribute('aria-expanded', String(on)); });
  $<HTMLInputElement>('hour').addEventListener('input', (e) => { dayRun++; hour = +(e.target as HTMLInputElement).value; light(); });
  document.querySelectorAll<HTMLButtonElement>('#season button').forEach((b) => b.addEventListener('click', () => setSeason(b.dataset.s as Season)));
  function setSeason(to: Season) { dayRun++; const [r0, s0] = daylight(season), [r1, s1] = daylight(to), wasDay = hour > r0 && hour < s0; season = to; document.querySelectorAll<HTMLElement>('#season button').forEach((o) => o.setAttribute('aria-pressed', String(o.dataset.s === to))); if (wasDay) setHour(clamp(hour, r1 + 1, s1 - 1.2)); else light(); place?.setSeason(season); region.clear(place?.data ?? null, season); seasonChanged(); }
  const stick = $('stick'), knob = stick.firstElementChild as HTMLElement; let thumb: number | null = null;
  const slide = (e: PointerEvent) => { const b = stick.getBoundingClientRect(), x = (e.clientX - b.left - b.width / 2) / 42, y = (e.clientY - b.top - b.height / 2) / 42, l = Math.max(1, Math.hypot(x, y)); rig.stick.x = x / l; rig.stick.y = y / l; knob.style.transform = `translate(${(x / l) * 32}px,${(y / l) * 32}px)`; };
  stick.addEventListener('pointerdown', (e) => { thumb = e.pointerId; stick.setPointerCapture(e.pointerId); slide(e); }); stick.addEventListener('pointermove', (e) => { if (e.pointerId === thumb) slide(e); });
  for (const e of ['pointerup', 'pointercancel'] as const) stick.addEventListener(e, () => { thumb = null; rig.stick.x = rig.stick.y = 0; knob.style.transform = ''; });
  const q = $<HTMLInputElement>('q'), hits = $('hits');
  const search = () => { const s = q.value.trim().toLowerCase(); if (!place || s.length < 2) { hits.hidden = true; return; } const found = place.data.buildings.map((b, i) => ({ b, i })).filter(({ b }) => (b.n ?? '').toLowerCase().includes(s) || (b.t ?? '').toLowerCase().includes(s)).slice(0, 7); hits.hidden = false; hits.replaceChildren(...(found.length ? found.map(({ b, i }) => h('li', {}, h('button', { type: 'button', onclick: () => { hits.hidden = true; q.value = ''; q.blur(); if (rig.mode !== 'fly') setMode('fly'); rig.mode = 'fly'; openHouse(i); } }, b.t ?? b.n!))) : [h('li', {}, 'Press Enter to search')])); };
  q.addEventListener('input', search); $('find').addEventListener('submit', (e) => { e.preventDefault(); const first = hits.querySelector('button'); if (first && !hits.hidden) first.click(); else void request(q.value); });
  /** A request in plain words, such as "4 beds under 450 near the train". Read here in the page; nothing is sent anywhere. */
  async function request(text: string) {
    if (!text.trim()) return; hits.hidden = true; const m = read(text, [...info.places.map((p) => [p.id, p.name] as [string, string]), ...info.towns.map((t) => [slug(t.name), t.name] as [string, string])]);
    if (m.do === 'fairhousing') { toast('This site can’t answer questions about who lives somewhere or how safe it is. Local police and census sites publish that.'); return; }
    if (m.do === 'search' && m.more) for (const [k, v] of Object.entries(asked)) m[k] ??= v;
    if (m.do === 'inside' && !listing) { toast('Pick a home for sale first, then step inside.'); return; }
    const ok = await act(m); if (ok) { q.value = ''; q.blur(); if (m.do === 'search') toast(found.length === 1 ? 'One home fits' : `${found.length} homes fit, cheapest first`); } else toast(m.do === 'search' ? 'No sample home fits that. Try a higher price or fewer bedrooms.' : m.do === 'find' ? 'That address isn’t in this neighborhood.' : 'Try a street address, a town, or “3 beds under 450 near the train”.');
  } addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { stopTour(); hits.hidden = true; $('lightbox').hidden = true; if (inside && place) { const i = place.data.listings.indexOf(listing!); closeInside(); if (i >= 0) openListing(i); } } });

  // Frame loop
  let last = performance.now(), slow = 0, frames = 0, n = 0; const focus = new THREE.Vector3(), lastSun = new THREE.Vector4();
  let leaving = false;
  const frame = (now: number) => {
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; n++; shared.uTime.value += dt;
    if (drive && place && rig.mode === 'drive') {
      drive.d += dt * 7.5 * drive.dir; if (drive.d < 6 || drive.d > drive.t.length - 6) { drive.dir = drive.d < 6 ? 1 : -1; rig.yaw += Math.PI; }
      const a = drive.t.sample(drive.d - 2 * drive.dir), b = drive.t.sample(drive.d + 5 * drive.dir), p = drive.t.sample(drive.d), dirA = Math.atan2(b.x - a.x, b.z - a.z), old = (drive as { a?: number }).a; let da = old === undefined ? 0 : dirA - old; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) < 1) rig.yaw += da; (drive as { a?: number }).a = dirA;
      rig.place(place.data.x + p.x - Math.cos(dirA) * 1.6, 1.55, place.data.z + p.z + Math.sin(dirA) * 1.6);
    }
    shiftView(); rig.update(dt); const cam = rig.cam, low = cam.position.y < 12;
    if (inside && !leaving) { const t = inside.track(cam.position.x, cam.position.z, dt); rig.floor += (t.floor - rig.floor) * Math.min(1, dt * 14); if (t.moved && !rig.guided) stop = inside.stop; if (t.moved) { interest.room(STOPS[inside.stop]!.name); pressRoom(); } if (t.out) { leaving = true; void stepOut().finally(() => (leaving = false)); } }
    if (!inside) {
      place?.update(dt, cam.position, sky.night); if (rig.mode === 'fly' && !rig.flying) focus.copy(rig.target); else { const l = Math.min(400, cam.position.y * 1.3 + 22); focus.set(cam.position.x - Math.sin(rig.yaw) * l, 0, cam.position.z - Math.cos(rig.yaw) * l); }
      const ext = clamp(cam.position.y * 1.5 + 60, 75, 6000), key = lastSun; sky.follow(focus, ext); sky.refresh();
      if (shadowDirty > 0 || Math.hypot(key.x - focus.x, key.y - focus.z) > ext * 0.01 || Math.abs(key.z - ext) > ext * 0.02 || (place && n % (mobile ? 4 : 2) === 0 && ext < 400)) { renderer.shadowMap.needsUpdate = true; shadowDirty--; key.set(focus.x, focus.z, ext, 0); }
      (scene.fog as THREE.FogExp2).density = clamp(0.0011 / (1 + cam.position.y / 45), 0.000016, 0.0011); grass.update(renderer, cam.position, place?.lawn, low && !!place);
      if (n % 12 === 0) atDoor();
      if (place && low && (n % 12 === 0 || !$('street').textContent) && !$('street').hidden) { const t = nearestTrack(cam.position.x - place.data.x, cam.position.z - place.data.z); if (t) $('street').textContent = t.name; }
    }
    // The rooms carry their own finished light, so they skip the picture passes
    if (inside) renderer.render(inside.scene, cam); else if (composer) composer.render(dt); else renderer.render(scene, cam);
    const pk = shared.uPeek.value, on = place && picked !== null && !inside && rig.mode === 'fly' && rig.dist < 160; if (on) { const b = place!.data.buildings[picked!]!, [px, pz] = world(b, 0, 2); if (pk.w < 0.02) pk.set(px, 3, pz, pk.w); else { pk.x += (px - pk.x) * 0.1; pk.z += (pz - pk.z) * 0.1; } } pk.w += ((on ? 1 : 0) - pk.w) * Math.min(1, raw * 3);
    movePins(); if (n % 15 === 0) { stepper(); if (embedded) heard(); }
    // If this device can't keep up, trade sharpness for smoothness
    if (raw < 0.5 && !document.hidden && !params.has('fixed')) { slow += raw; if (++frames === 50) { const avg = slow / frames; if (avg > 0.034 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.82); resize(); } else if (avg > 0.045 && ao?.enabled && composer) { composer = undefined; resize(); } frames = 0; slow = 0; } }
    requestAnimationFrame(frame);
  };

  const ROOMS: Record<string, string> = { entry: 'Entry', living: 'Living room', kitchen: 'Kitchen', dining: 'Dining room', bedroom: 'Bedroom', bathroom: 'Bathroom' };
  const now = () => { const b = picked !== null && place ? place.data.buildings[picked] : undefined, l = listing; return { place: where?.id ?? null, room: inside ? (Object.keys(ROOMS).find((k) => ROOMS[k] === STOPS[stop]?.name) ?? null) : null, home: l ? { index: place!.data.listings.indexOf(l), street: l.street, price: l.price, beds: l.beds, baths: l.baths, sqft: l.sqft } : b?.n ? { address: b.n } : null }; };
  const act = async (m: Record<string, unknown>): Promise<boolean> => {
    const text = (k: string) => (typeof m[k] === 'string' ? (m[k] as string) : ''), at = () => (place && listing ? place.data.listings.indexOf(listing) : -1);
    switch (m.do) {
      case 'search': return (await seek(readFilter({ ...m, type: undefined }))) > 0; // the message's own "type" isn't a home type
      case 'next': return visit(foundAt + 1);
      case 'back': return visit(foundAt - 1);
      case 'find': { if (!place) return false; const i = byAddress(text('address')); if (i < 0) return false; if (inside) closeInside(); openHouse(i); return true; }
      case 'place': { const p = info.places.find((x) => x.id === text('where')), t = info.towns.find((x) => slug(x.name) === text('where')); if (p) await goPlace(p); else if (t) await goTown(t.name); else return false; return true; }
      case 'walk': { if (!place) return false; if (inside) closeInside(); if (picked !== null && place.data.buildings[picked]!.d) { stopTour(); void approach(place.data.buildings[picked]!); } else goMode('walk'); return true; }
      case 'inside': if (at() < 0) return false; if (!inside) await openInside(at()); return true;
      case 'outside': { const i = at(); if (!inside) return false; closeInside(); if (i >= 0) openListing(i); return true; }
      case 'room': { const k = STOPS.findIndex((s) => s.name === ROOMS[text('room')]); if (k < 0 || (at() < 0 && !inside)) return false; if (inside) await room(k); else await openInside(at(), k); return true; }
      case 'stop': stopTour(); rig.endGuide(); rig.stopFilm(); if (rig.mode === 'drive') goMode('walk'); return true;
      default: return false;
    }
  };
  let quiet = 0, last0 = ''; const heard = () => { const s = JSON.stringify(now()); if (s === last0) return; last0 = s; if (!quiet) tell({ type: 'nino:at', ...now() }); };
  if (embedded) addEventListener('message', (e) => {
    if (e.source !== window.parent || typeof e.data !== 'object' || !e.data) return; const m = e.data as Record<string, unknown>;
    if (m.type === 'nino:film-play' && params.get('film')) void film(params.get('film')!, (params.get('sold') ?? '').split('|').filter(Boolean));
    if (m.type === 'nino:do') { quiet++; void act(m).catch(() => false).then((ok) => { quiet--; last0 = JSON.stringify(now()); tell({ type: 'nino:did', id: m.id, ok, ...now(), ...(m.do === 'search' ? { count: found.length } : {}) }); }); }
  });
  if (params.has('film')) document.body.classList.add('filming');

  light(); resize(); onAgent(() => { panel.querySelectorAll('.agent').forEach((o) => o.replaceWith(agentCard(() => contact(listing ?? undefined)))); });
  if (embedded) document.body.classList.add('embedded');
  const route = (first = false) => { const id = location.hash.slice(1), p = info.places.find((x) => x.id === id), t = info.towns.find((x) => x.name.toLowerCase().replace(/ /g, '-') === id); if (p && (first || where !== p)) void goPlace(p, first ? 0.1 : 2.6); else if (t) void goTown(t.name, first ? 0.01 : 2.4); else void goRegion(first ? 0.01 : 2.4); };
  addEventListener('hashchange', () => route()); rig.cam.position.set(300, 13000, 14000); route(true);
  requestAnimationFrame(frame); setTimeout(() => $('load').classList.add('off'), 350);
  if (params.has('test')) Object.assign(window, { app: { rig, film, search: seek, visit, approach, openListing, openHouse, tour, setTab: (t: 'sale' | 'sold') => { tab = t; homes(); }, openInside, goMode, stand, room, renderer, setHour, setSeason, get place() { return place; } } });
}

start().catch((e) => { console.error(e); $('loadtext').textContent = 'This page needs 3D graphics (WebGL 2), and couldn’t start them here. Try an up-to-date Chrome, Safari, Edge or Firefox.'; $('bar').hidden = true; });
