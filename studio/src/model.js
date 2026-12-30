// The scale model: one neighborhood on a base, lit by the real sun, drawn only when something changes.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Quaternion, RGBADepthPacking, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4, WebGLRenderer } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trees } from './trees.js';
import Builder from './town.worker.js?worker';
import { clamp, colors, css, ease, mix, smooth, sun } from './sky.js';

const UP = new Vector3(0, 1, 0), box = (a, b, c, d, e, f, color) => { const g = new BoxGeometry(d - a, e - b, f - c).translate((a + d) / 2, (b + e) / 2, (c + f) / 2), k = new Color(color), n = g.attributes.position.count, v = new Float32Array(n * 3); for (let i = 0; i < n; i++) v.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new BufferAttribute(v, 3)); return g; };

const HALF = 560;
/** Plain arrays to something the graphics card can draw. */
export const solid = ({ index, ...parts }) => { const g = new BufferGeometry(); for (const [k, a] of Object.entries(parts)) g.setAttribute(k, new BufferAttribute(a, k === 'aInfo' ? 4 : 3)); return g.setIndex(new BufferAttribute(index, 1)); };

export class Model {
  /** host: the element the picture fills. "sky" gets the page colors as CSS variables. */
  constructor(host, { base, sky = host, still = false } = {}) {
    this.tick = this.tick.bind(this); this.host = host; this.sky = sky; this.base = base; this.still = still; this.small = Math.min(innerWidth, innerHeight) < 700; this.cache = new Map(); this.labels = []; this.anims = new Set(); this.listeners = [];
    this.slow = /[?&]debug/.test(location.search); // for test machines without a graphics card
    const canvas = this.canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); host.prepend(canvas);
    const r = this.r = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(this.slow ? 0.8 : Math.min(devicePixelRatio, this.small ? 1.75 : 2)); r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false;
    this.scene = new Scene(); this.camera = new PerspectiveCamera(32, 1, 1, 9000);
    this.hemi = new HemisphereLight('#ffffff', '#b9c39a', 1.6); this.light = new DirectionalLight('#ffffff', 3); this.light.castShadow = true; this.light.shadow.mapSize.setScalar(this.small || this.slow ? 2048 : 4096); this.scene.add(this.hemi, this.light, this.light.target);
    this.u = { uRise: { value: 0 }, uSale: { value: 0 }, uSold: { value: 0 }, uPick: { value: -1 }, uHide: { value: -1 }, uGlow: { value: 0 }, uSnow: { value: 0 }, uClear: { value: new Vector4(0, 0, 0, 0) }, uSaleC: { value: new Color('#ff4326') }, uSoldC: { value: new Color('#ffc21f') }, uPickC: { value: new Color('#1668d8') } };
    this.mat = this.patch(new MeshLambertMaterial({ vertexColors: true })); this.treeMat = this.patch(new MeshLambertMaterial({ vertexColors: true }), true); this.depth = this.patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking })); this.treeDepth = this.patch(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), true); this.plain = new MeshLambertMaterial({ vertexColors: true });
    this.view = { x: 0, y: 0, z: 0, dist: 2000, yaw: 0.6, pitch: 0.6, ox: 0, oy: 0 }; this.hour = 9; this.sway = [0, 0]; this.fitted = null;
    this.sizes = new ResizeObserver(() => this.resize()); this.eyes = new IntersectionObserver((l) => { this.seen = l.at(-1).isIntersecting; if (this.seen) this.wake(); }); this.sizes.observe(host); this.eyes.observe(host);
    document.addEventListener('visibilitychange', () => this.wake()); this.resize();
  }
  patch(m, tree = false) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        uniform float uRise, uHide, uPick; uniform vec4 uClear; ${tree ? '' : 'attribute vec4 aInfo; varying vec4 vInfo;'} varying float vTop;
        float riseAt(float d){ float t = clamp((uRise * 1.72 - d) / .5, 0., 1.), b = t - 1.; return 1. + b * b * (2.4 * b + 1.4); }`)
        .replace('#include <begin_vertex>', tree ? `#include <begin_vertex>
          vec2 at = instanceMatrix[3].xz; transformed *= riseAt(min(1., length(at) / 790.) + .1); transformed *= 1. - uClear.w * (1. - smoothstep(uClear.z * .8, uClear.z, length(at - uClear.xy))); vTop = normal.y;`
        : `#include <begin_vertex>
          vInfo = aInfo; vTop = normal.y; if (aInfo.z > -.5) { transformed.y *= riseAt(aInfo.x); if (abs(aInfo.z - uHide) < .5) transformed *= 0.; }`);
      if (m.isMeshDepthMaterial) return;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSale, uSold, uGlow, uSnow, uPick, uRise; uniform vec3 uSaleC, uSoldC, uPickC; varying float vTop; ${tree ? '' : 'varying vec4 vInfo;'}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .97, 1.), uSnow * ${tree ? '.75 * smoothstep(-.1, .7, vTop)' : '.9 * smoothstep(.35, .8, vTop) * step(-1.5, vInfo.z)'});
          ${tree ? '' : `if (vInfo.z < -.5 && vInfo.z > -1.5 && uRise * 1.72 < vInfo.x) diffuseColor.rgb = vec3(.397, .604, .2);
          if (vInfo.y > .5) diffuseColor.rgb = vInfo.y < 1.5 ? mix(diffuseColor.rgb, uSaleC, uSale) : mix(diffuseColor.rgb, uSoldC, uSold);
          if (uPick > -.5 && abs(vInfo.z - uPick) < .5) diffuseColor.rgb = mix(diffuseColor.rgb, uPickC, .82);`}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${tree ? '' : 'totalEmissiveRadiance += vInfo.w * uGlow * vec3(1.6, 1.02, .42); if (vInfo.y > .5) totalEmissiveRadiance += diffuseColor.rgb * .16 * (vInfo.y < 1.5 ? uSale : uSold);'}`);
    };
    m.customProgramCacheKey = () => m.type + tree; return m;
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.w = w; this.h = h; this.r.setSize(w, h, false); this.camera.aspect = w / h; if (this.dive) { this.dive.camera.aspect = w / h; }
    this.wake();
  }
  /** Moves the picture to another part of the page. */
  adopt(host, sky = host) { if (host === this.host) return; this.sizes.disconnect(); this.eyes.disconnect(); this.host = host; this.sky = sky; host.prepend(this.canvas); this.sizes.observe(host); this.eyes.observe(host); this.night = undefined; this.lit = false; this.resize(); }
  /** Loads a neighborhood's data once and builds its meshes. */
data(id, yard) {
    const key = id + (yard ? '+' : ''), full = (f) => new URL(`${this.base}model/${f}.json`, location.href).href;
    if (!this.cache.has(key)) this.cache.set(key, new Promise((ok, no) => { const w = new Builder(), end = () => { w.terminate(); }; w.onmessage = ({ data }) => { end(); if (data.error) { this.cache.delete(key); no(new Error(data.error)); } else ok(data); }; w.onerror = (e) => { end(); this.cache.delete(key); no(e); }; w.postMessage({ url: full(id), yard: yard && full(`${id}-yard`) }); }));
    return this.cache.get(key);
  }
  async show(id, { animate = true, yard = !this.small } = {}) {
    const turn = this.turn = (this.turn ?? 0) + 1, { d, parts } = await this.data(id, yard); if (turn !== this.turn) return null;
    if (this.town && animate && !this.still) await this.to({ rise: 0 }, 520); if (turn !== this.turn) return null;
    this.town?.forEach((o) => { this.scene.remove(o); o.geometry.dispose(); o.dispose?.(); }); this.fold();
    const solids = parts.map((p, i) => { const o = new Mesh(solid(p), this.mat); o.receiveShadow = true; if (i) { o.castShadow = true; o.customDepthMaterial = this.depth; } return o; });
    this.town = [...solids, ...trees(d, this.treeMat, this.treeDepth, this.thin ? 0.3 : this.small ? 0.5 : 0.72, !this.small), ...this.pins(d), ...this.traffic(d)]; this.town.forEach((o) => { o.frustumCulled = false; this.scene.add(o); }); this.d = d; this.id = id; this.fitted = null;
    this.set({ rise: 0 }); this.wake(); return d;
  }
  /** A stick and ball over each recorded sale; taller means a higher price. */
  pins(d) {
    const g = mergeGeometries([new CylinderGeometry(0.42, 0.42, 1, 6).translate(0, 0.5, 0)]), ball = new SphereGeometry(3, 16, 12), m = new MeshBasicMaterial({ color: '#ffc21f' }), s = new MeshBasicMaterial({ color: '#ffffff' });
    this.stick = new InstancedMesh(g, s, d.sold.length); this.ball = new InstancedMesh(ball, m, d.sold.length); const hi = Math.max(1, ...d.sold.map((x) => x[1])); this.tops = d.sold.map((x) => 24 + 62 * (x[1] / hi)); return [this.stick, this.ball];
  }
  layPins() {
    const M = new Matrix4(), Q = new Quaternion(), k = this.u.uSold.value, vis = k > 0.001; this.stick.visible = this.ball.visible = vis; if (!vis) return; const size = clamp(this.view.dist / 900, 0.35, 1.1);
    this.d.sold.forEach((s, i) => { const b = this.d.b[s[0]], t = ease(clamp(k * 1.6 - (i % 7) * 0.09)), h = this.tops[i] * t * clamp(this.view.dist / 700, 0.4, 1); this.stick.setMatrixAt(i, M.compose(new Vector3(b[1], b[4], b[2]), Q, new Vector3(size * t + 1e-4, h + 1e-4, size * t + 1e-4))); this.ball.setMatrixAt(i, M.compose(new Vector3(b[1], b[4] + h, b[2]), Q, new Vector3().setScalar(size * t + 1e-4))); });
    this.stick.instanceMatrix.needsUpdate = this.ball.instanceMatrix.needsUpdate = true;
  }
  traffic(d) {
    const path = (f) => { const p = []; let l = 0; for (let i = 0; i < f.length; i += 2) { const q = [f[i] / 10, f[i + 1] / 10]; if (p.length) l += Math.hypot(q[0] - p.at(-1)[0], q[1] - p.at(-1)[1]); p.push([...q, l]); } return { p, l }; };
    this.roads = d.lines.map(path).filter((r) => r.l > 150); this.cars = []; this.train = null; const paint = ['#ff4326', '#ffffff', '#24507c', '#ffc21f', '#3b4754', '#9db4c4'];
    const n = this.still ? 0 : Math.min(this.small ? 14 : 26, this.roads.length); for (let i = 0; i < n; i++) this.cars.push({ road: this.roads[(i * 7) % this.roads.length], s: i * 137, v: 7 + (i % 5) * 1.4, way: i % 2 ? 1 : -1 });
    const body = mergeGeometries([box(-0.9, 0.35, -2.2, 0.9, 1, 2.2, '#ffffff'), box(-0.78, 1, -1.2, 0.78, 1.5, 1.1, '#6d8ba3'), box(-0.95, 0.05, -1.7, 0.95, 0.6, -1.1, '#2b333c'), box(-0.95, 0.05, 1.1, 0.95, 0.6, 1.7, '#2b333c')]);
    this.carMesh = new InstancedMesh(body, this.plain, Math.max(1, n)); this.carMesh.instanceMatrix.setUsage(DynamicDrawUsage); this.carMesh.count = 0; this.cars.forEach((_, i) => this.carMesh.setColorAt(i, new Color(paint[i % paint.length])));
    const list = [this.carMesh], rail = d.rail.map(path).sort((a, b) => b.l - a.l)[0];
    if (rail && rail.l > 500 && !this.still) { const car = mergeGeometries([box(-1.6, 0.9, -12.4, 1.6, 4.9, 12.4, '#dfe5ea'), box(-1.64, 3.3, -11.6, 1.64, 4.2, 11.6, '#3d5266'), box(-1.64, 1.6, -11.6, 1.64, 2.4, 11.6, '#3d5266'), box(-1.65, 2.6, -12.4, 1.65, 2.95, 12.4, '#1f7a4d'), box(-1.3, 0.3, -9.5, 1.3, 0.9, 9.5, '#3a3f45')]); this.train = { rail, s: rail.l * 0.45, wait: 0 }; this.trainMesh = new InstancedMesh(car, this.plain, 6); this.trainMesh.instanceMatrix.setUsage(DynamicDrawUsage); this.trainMesh.count = 0; list.push(this.trainMesh); }
    return list;
  }
  drive(dt) {
    const M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), on = this.u.uRise.value > 0.95; this.carMesh.count = on ? this.cars.length : 0;
    const at = (r, s) => { let lo = 0, hi = r.p.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; r.p[m][2] <= s ? (lo = m) : (hi = m); } const a = r.p[lo], b = r.p[hi], k = (s - a[2]) / (b[2] - a[2] || 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    if (on) this.cars.forEach((c, i) => { c.s = (c.s + c.v * dt) % c.road.l; const s = c.way > 0 ? c.s : c.road.l - c.s, [x, z, dx, dz] = at(c.road, s), e = Math.min(c.s, c.road.l - c.s), k = smooth(0, 7, e) * (Math.max(Math.abs(x), Math.abs(z)) < HALF - 4 ? 1 : 0) + 1e-4, ux = dx * c.way, uz = dz * c.way; this.carMesh.setMatrixAt(i, M.compose(new Vector3(x - uz * 1.7, 0.22, z + ux * 1.7), Q.setFromAxisAngle(UP, Math.atan2(ux, uz)), S.setScalar(k * 1.12))); });
    this.carMesh.instanceMatrix.needsUpdate = true;
    if (this.train) { const t = this.train; this.trainMesh.count = on ? 6 : 0; if (t.wait > 0) t.wait -= dt; else { t.s += 19 * dt; if (t.s > t.rail.l + 180) { t.s = -20; t.wait = 9; } } for (let i = 0; i < 6; i++) { const s = t.s - i * 25.6, ok = s > 2 && s < t.rail.l - 2, [x, z, dx, dz] = at(t.rail, clamp(s, 0, t.rail.l)); this.trainMesh.setMatrixAt(i, M.compose(new Vector3(x, 0.2, z), Q.setFromAxisAngle(UP, Math.atan2(dx, dz)), S.setScalar(ok && Math.max(Math.abs(x), Math.abs(z)) < HALF - 11 ? 1 : 1e-4))); } this.trainMesh.instanceMatrix.needsUpdate = true; }
  }
  /** Swaps one plain house for its opened version. */
  unfold(house, b) { this.fold(); this.house = house; this.hidden = b; this.scene.add(house.group); this.u.uHide.value = b; this.r.shadowMap.needsUpdate = true; this.fitted = null; this.wake(); }
  fold() { if (!this.house) return; this.scene.remove(this.house.group); this.house.group.traverse((o) => o.geometry?.dispose()); this.house = null; this.u.uHide.value = -1; }
  snow(on) {
    if (on && !this.flakes) { const n = 2200, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = Math.random(); this.flakes = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(p, 3)), new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new Vector3() }, s: { value: 800 }, px: { value: this.r.getPixelRatio() } }, vertexShader: 'uniform float t, s, px; uniform vec3 c; void main(){ vec3 p = position; p.y = fract(p.y - t * (.05 + .03 * p.x)); p.x = fract(p.x + sin(t * .4 + p.z * 20.) * .01); vec3 w = c + (p - vec3(.5, 0., .5)) * vec3(s, s * .5, s); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); gl_PointSize = px * (2. + 2.5 * position.z); }', fragmentShader: 'void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., 1., 1., .9 * smoothstep(.5, .2, d)); }' })); this.flakes.frustumCulled = false; this.scene.add(this.flakes); }
    if (this.flakes) this.flakes.visible = on; void this.to({ snow: on ? 1 : 0 }, 1400);
  }
  /** Changes numbers at once: camera (x y z dist yaw pitch ox oy), hour, rise, sale, sold, snow, open, clear, photo. */
  set(v) {
    for (const [k, n] of Object.entries(v)) {
      if (k in this.view) this.view[k] = n; else if (k === 'hour') { if (Math.abs(n - this.hour) > 0.001) { this.hour = n; this.lit = false; } }
      else if (k === 'rise') { this.u.uRise.value = n; this.r.shadowMap.needsUpdate = true; } else if (k === 'sale') this.u.uSale.value = n; else if (k === 'sold') this.u.uSold.value = n; else if (k === 'snow') this.u.uSnow.value = n;
      else if (k === 'open') { if (this.open !== n || this.opened !== this.house) { this.open = n; this.opened = this.house; this.house?.open(n); this.r.shadowMap.needsUpdate = true; } } else if (k === 'clear') { if (this.u.uClear.value.w !== n) { this.u.uClear.value.w = n; this.r.shadowMap.needsUpdate = true; } }
    }
    this.wake();
  }
  get(k) { return k in this.view ? this.view[k] : k === 'hour' ? this.hour : k === 'open' ? (this.open ?? 0) : k === 'clear' ? this.u.uClear.value.w : { rise: this.u.uRise, sale: this.u.uSale, sold: this.u.uSold, snow: this.u.uSnow }[k].value; }
  /** Moves numbers over time. A newer move of the same number wins. */
  to(v, ms = 1200, curve = ease) {
    if (this.still || !ms) { this.set(v); return Promise.resolve(); }
    const from = Object.fromEntries(Object.keys(v).map((k) => [k, this.get(k)])); if ('yaw' in v) { v = { ...v }; v.yaw = from.yaw + (((v.yaw - from.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; }
    for (const a of this.anims) for (const k of Object.keys(v)) delete a.v[k];
    return new Promise((done) => { this.anims.add({ v, from, ms, curve, t: 0, done }); this.wake(); });
  }
  halt() { for (const a of this.anims) a.done(); this.anims.clear(); }
  wake() { this.dirty = true; if (!this.raf && this.seen !== false && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  tick(now) {
    this.raf = 0; if (this.seen === false || document.hidden || this.off) return; const dt = Math.min(this.slow ? 9 : 0.05, (now - this.last) / 1000); this.last = now;
    for (const a of [...this.anims]) { a.t += dt * 1000; const t = clamp(a.t / a.ms), k = a.curve(t), next = {}; for (const [n, end] of Object.entries(a.v)) next[n] = n === 'dist' ? Math.exp(mix(Math.log(a.from[n]), Math.log(end), k)) : mix(a.from[n], end, k); this.set(next); if (t >= 1) { this.anims.delete(a); a.done(); } }
    this.beat?.(dt);
    // Small screens draw the slow background traffic at half rate
    this.odd = !this.odd; const moving = this.town && !this.still, busy = this.dirty || this.anims.size; this.dirty = false; this.lag = (this.lag ?? 0) + dt;
    if (busy || !this.small || this.odd) { if (moving && !this.space) this.drive(this.lag); if (this.flakes?.visible) this.flakes.material.uniforms.t.value += this.lag; this.lag = 0; this.draw(); }
    this.pace(now);
    if (!this.raf && ((moving && !this.slow) || this.anims.size || this.dirty)) this.raf = requestAnimationFrame(this.tick);
  }
  /** Watches how long frames really take, and draws fewer pixels, then fewer trees, on a device that can't keep up. */
  pace(now) {
    const gap = now - (this.before ?? 0); this.before = now; if (gap > 300 || this.slow) return; this.gap = (this.gap ?? 16) * 0.92 + gap * 0.08; this.frames = (this.frames ?? 0) + 1; if (this.frames < 40 || this.gap < 38) return;
    this.frames = 0; this.gap = 16; const p = this.r.getPixelRatio(); if (p > 1) { this.r.setPixelRatio(Math.max(1, p * 0.75)); this.resize(); } else if (!this.thin) { this.thin = true; this.town?.forEach((o) => { if (o.isInstancedMesh && o.material === this.treeMat) o.count = Math.ceil(o.count * 0.55); }); this.r.shadowMap.needsUpdate = true; }
  }
  paint() {
    const s = sun(this.hour), c = colors(this.hour), day = smooth(-0.04, 0.1, s.alt), low = Math.max(s.y, 0.3), k = Math.hypot(s.x, s.z) || 1, flat = Math.sqrt(1 - low * low); this.dir = new Vector3((s.x / k) * flat, low, (s.z / k) * flat);
    this.light.color.setRGB(...c.sun.map((v) => v / 255), 'srgb'); this.light.intensity = mix(0.9, 2.7 * clamp(0.92 / low, 1, 2.2) ** 0.75, day); this.hemi.color.setRGB(...c.sky.map((v) => v / 255), 'srgb'); this.hemi.groundColor.set('#b9c39a').multiplyScalar(mix(0.25, 1, day)); this.hemi.intensity = mix(0.85, 2.15, day); this.u.uGlow.value = c.glow; this.colors = c; this.lit = true; this.fitted = null; this.tone();
  }
  tone() {
    if (!this.colors) { this.paint(); return; }
    const c = this.colors, sp = this.space ?? 0, dark = [4, 9, 26], v = (a) => a.map((n, i) => mix(n, dark[i], sp)), top = v(c.top), low = v(c.low), night = this.flying || sp > 0.45 || this.hour > 19.9 || this.hour < 5.6; this.sky.style.setProperty('--sky', css(top)); this.sky.style.setProperty('--low', css(low));
    if (night !== this.night) { this.night = night; this.sky.toggleAttribute('data-night', night); } this.listeners.forEach((f) => f(this));
  }
  draw() {
    if (!this.lit) this.paint(); const v = this.view, cam = this.camera, yaw = v.yaw + this.sway[0], pitch = clamp(v.pitch + this.sway[1], 0.06, 1.5707);
    cam.position.set(v.x + v.dist * Math.sin(yaw) * Math.cos(pitch), v.y + v.dist * Math.sin(pitch), v.z + v.dist * Math.cos(yaw) * Math.cos(pitch)); cam.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)); cam.lookAt(v.x, v.y, v.z);
    cam.near = Math.max(0.5, v.dist * 0.12); cam.far = v.dist * 2 + 2600; cam.setViewOffset(this.w, this.h, -v.ox * this.w, v.oy * this.h, this.w, this.h);
    const r = clamp(v.dist * 0.36, 34, 810), f = this.fitted;
    if (!f || Math.abs(f.r / r - 1) > 0.16 || Math.hypot(f.x - v.x, f.z - v.z) > f.r * 0.14) { const R = r * 1.12, L = this.light, s = L.shadow.camera; L.target.position.set(v.x, 0, v.z); L.position.copy(L.target.position).addScaledVector(this.dir, 1500); s.left = s.bottom = -R; s.right = s.top = R; s.near = 100; s.far = 3200; s.updateProjectionMatrix(); L.shadow.normalBias = R / 900; L.shadow.bias = -0.0004; this.fitted = { x: v.x, z: v.z, r }; this.r.shadowMap.needsUpdate = true; L.target.updateMatrixWorld(); }
    if (this.town) this.layPins(); if (this.flakes?.visible) { this.flakes.material.uniforms.c.value.set(v.x, 0, v.z); this.flakes.material.uniforms.s.value = Math.max(60, v.dist * 0.9); }
    this.r.clear(); if (this.dive && this.diving) { const o = this.dive.camera; o.setViewOffset(this.w, this.h, -v.ox * this.w, v.oy * this.h, this.w, this.h); this.r.render(this.dive.scene, o); this.r.clearDepth(); }
    if (this.town && !this.hold) this.r.render(this.scene, cam); this.place();
  }
  label(el, x, y, z, rank = 0) { const l = { el, p: new Vector3(x, y, z), rank }; this.labels.push(l); this.labels.sort((a, b) => b.rank - a.rank); return l; }
  drop(list) { this.labels = this.labels.filter((l) => !list.includes(l)); list.forEach((l) => l.el.remove()); }
  place() {
    const kept = [], p = new Vector3(); for (const l of this.labels) { const want = l.show !== false && !this.hold; if (want) p.copy(l.p).project(this.camera); const x = ((p.x + 1) / 2) * this.w, y = ((1 - p.y) / 2) * this.h; l.w ??= l.el.offsetWidth || 80; const hw = l.w / 2, inside = want && p.z < 1 && x > hw + 4 && x < this.w - hw - 4 && y > 70 && y < this.h - 10, ok = inside && !kept.some((k) => Math.abs(k[0] - x) < k[2] + hw + 4 && Math.abs(k[1] - y) < 36); if (ok) { kept.push([x, y, hw]); l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } if (l.on !== ok) { l.on = ok; l.el.toggleAttribute('data-on', ok); l.el.inert = !ok; } }
  }
  /** The landing photo lies over the model and fades as the houses come up through it. */
  async land(dive, view, { onSpace } = {}) {
    this.dive = dive; dive.camera.aspect = this.w / this.h; this.diving = true; this.hold = true; const top = { x: 0, y: 0, z: 0, dist: view.dist, yaw: 0, pitch: Math.PI / 2, ox: view.ox, oy: view.oy }; this.set(top);
    const step = (ms, f) => new Promise((done) => { const a = { v: {}, from: {}, ms, curve: (t) => { f(t); return t; }, t: 0, done }; this.anims.add(a); this.wake(); });
    const cover = new Mesh(new PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2).translate(0, 0.6, 0), dive.maps.at(-1).material.clone()); cover.material.uniforms.map.value = dive.photo; cover.material.uniforms.a.value = 1; cover.material.depthTest = true; cover.renderOrder = 5; this.cover = cover;
    const fly = (t) => { dive.set(t, view.dist); this.space = dive.space; this.tone(); };
    await step(6200, (t) => fly(0.5 - 0.5 * Math.cos(Math.PI * t ** 1.05))); if (!this.dive) return; this.space = 0; this.flying = false; this.tone(); onSpace?.();
    if (this.town) { this.hold = false; this.scene.add(cover); } await step(500, (t) => dive.set(1, view.dist, t)); if (!this.dive) return; this.diving = false;
    void step(1900, (t) => { cover.material.uniforms.a.value = 1 - smooth(0.05, 1, t); }).then(() => { this.scene.remove(cover); cover.geometry.dispose(); });
    void this.to({ rise: 1 }, 3000, (t) => t); await this.to(view, 3000); this.skipDive();
  }
  skipDive() { if (!this.dive) return; this.diving = this.hold = this.flying = false; this.space = 0; if (this.cover) this.scene.remove(this.cover); this.dive.maps.forEach((m) => { m.material.uniforms.map.value.dispose(); m.geometry.dispose(); }); this.dive = null; this.tone(); this.wake(); }
}
export { ease };
