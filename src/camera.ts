import * as THREE from 'three';
import { clamp, lerp } from './util';

export type Mode = 'fly' | 'walk' | 'drive' | 'inside';
interface Pose { x: number; y: number; z: number; yaw: number; pitch: number }
/** One key view of a film: what it looks at, from how far, and when. */
export interface Shot { t: number; x: number; y: number; z: number; dist: number; yaw: number; pitch: number }
interface Route { pts: THREE.Vector2[]; at: number[]; d: number; v: number; pace: number; yaw?: number; done: (arrived: boolean) => void }
const EYE = 1.65, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * One camera for every scale. In fly mode it circles a point on the ground; in walk mode it stands at eye height.
 * yaw 0 looks north; pitch is negative when looking down.
 */
export class Rig {
  readonly cam = new THREE.PerspectiveCamera(50, 1, 0.5, 40000);
  mode: Mode = 'fly';
  target = new THREE.Vector3(); dist = 14000; yaw = 0; pitch = -0.9;
  private pos = new THREE.Vector3(); private vel = { x: 0, z: 0, yaw: 0, pitch: 0, zoom: 0 };
  private flight?: { from: Pose; to: Pose; t: number; time: number; lift: number; done: () => void };
  private keys = new Set<string>(); private walkTo?: THREE.Vector2; private ptr = new Map<number, { x: number; y: number }>();
  private down = { x: 0, y: 0, t: 0, moved: false, button: 0 }; busy = false;
  /** The phone's thumb stick, -1 to 1 each way; y is down. */
  stick = { x: 0, y: 0 };
  /** Height of the floor under the visitor's feet, and how fast they walk in metres a second. */
  floor = 0; pace = 1.5;
  private gait = 0; private route?: Route; private film?: { keys: Shot[]; t: number; at?: number; done: (finished: boolean) => void }; private lookedAt = -1e9;
  bounds = { x: 0, z: 0, half: 9000, min: 25, max: 22000 };
  onTap: (x: number, y: number) => void = () => {}; onHover: (x: number, y: number) => void = () => {}; onMove: () => void = () => {};
  collide?: (x: number, z: number) => [number, number];

  constructor(private el: HTMLElement) {
    el.addEventListener('pointerdown', (e) => { this.stopFilm(); el.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.ptr.size === 1) this.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, button: e.button }; else this.down.moved = true; });
    el.addEventListener('pointermove', (e) => this.drag(e));
    const up = (e: PointerEvent) => { if (!this.ptr.delete(e.pointerId)) return; if (e.type === 'pointerup' && !this.down.moved && this.ptr.size === 0 && this.down.button === 0 && performance.now() - this.down.t < 500) this.onTap(e.clientX, e.clientY); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.stopFilm(); if (this.flight) return; const k = clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160); if (this.mode === 'fly') this.zoom(Math.exp(k * 0.0014), e.clientX, e.clientY); else if (this.mode === 'walk' || this.mode === 'inside') this.vel.z -= k * 0.008; this.onMove(); }, { passive: false });
    addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase(); if (k === 'shift') this.keys.add(k); if (/^(arrow|[wasdqe]$)/.test(k)) { if ((e.target as HTMLElement).tagName !== 'BUTTON') e.preventDefault(); this.keys.add(k); this.walkTo = undefined; this.onMove(); } });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => this.keys.clear());
  }

  private drag(e: PointerEvent) {
    const p = this.ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.onHover(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; if (!this.down.moved && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 6) return;
    if (!this.down.moved) { this.down.moved = true; this.onMove(); }
    if (this.flight) { p.x = e.clientX; p.y = e.clientY; return; }
    if (this.mode !== 'fly') { this.lookedAt = performance.now(); const s = (this.cam.fov / 50) * 0.0042; this.yaw += dx * s; this.pitch = clamp(this.pitch + dy * s, -1.2, 1.1); }
    else if (this.ptr.size >= 2) {
      const o = [...this.ptr.entries()].find(([id]) => id !== e.pointerId)![1], d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      const a0 = Math.atan2(p.y - o.y, p.x - o.x), a1 = Math.atan2(e.clientY - o.y, e.clientX - o.x); let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      if (d1 > 10) this.zoom(clamp(d0 / d1, 0.8, 1.25)); this.yaw += da; this.pitch = clamp(this.pitch - dy * 0.0022, -1.5, -0.12);
    } else if (this.down.button === 2 || e.shiftKey || e.ctrlKey) { this.yaw += dx * 0.005; this.pitch = clamp(this.pitch - dy * 0.004, -1.5, -0.12); }
    else { const k = (this.dist * Math.tan((this.cam.fov * Math.PI) / 360) * 2) / this.el.clientHeight, f = k / Math.max(0.35, Math.sin(-this.pitch)), c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.target.x -= dx * k * c + dy * f * s; this.target.z -= -dx * k * s + dy * f * c; this.vel.x = this.vel.z = 0; }
    p.x = e.clientX; p.y = e.clientY;
  }

  ray(x: number, y: number) { const r = this.el.getBoundingClientRect(), v = new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(this.cam); return { o: this.cam.position.clone(), d: v.sub(this.cam.position).normalize() }; }
  ground(x: number, y: number): THREE.Vector3 | null { const { o, d } = this.ray(x, y); return d.y > -0.01 ? null : o.addScaledVector(d, -o.y / d.y); }

  zoom(k: number, x?: number, y?: number) {
    const d = clamp(this.dist * k, this.bounds.min, this.bounds.max), g = x !== undefined && y !== undefined ? this.ground(x, y) : null;
    if (g) { const f = 1 - d / this.dist; if (g.distanceTo(this.target) < this.dist * 2) { this.target.x += (g.x - this.target.x) * f; this.target.z += (g.z - this.target.z) * f; } } this.dist = d;
  }
  strollTo(x: number, z: number) { this.endGuide(); this.walkTo = new THREE.Vector2(x, z); }

  private pose(): Pose { return { x: this.cam.position.x, y: this.cam.position.y, z: this.cam.position.z, yaw: this.yaw, pitch: this.pitch }; }
  private orbit(t: THREE.Vector3, dist: number, yaw: number, pitch: number): Pose { const h = Math.cos(pitch) * dist; return { x: t.x + Math.sin(yaw) * h, y: Math.max(1.7, Math.sin(-pitch) * dist), z: t.z + Math.cos(yaw) * h, yaw, pitch }; }

  flyTo(o: { x: number; z: number; dist: number; yaw?: number; pitch?: number }, time = 2.2): Promise<void> {
    const t = new THREE.Vector3(o.x, 0, o.z), yaw = o.yaw ?? this.yaw, pitch = o.pitch ?? -0.7;
    return this.travel(this.orbit(t, o.dist, yaw, pitch), time, () => { this.mode = 'fly'; this.target.copy(t); this.dist = o.dist; });
  }
  walkAt(x: number, z: number, yaw: number, pitch = 0.02, time = 2.2): Promise<void> { return this.travel({ x, y: EYE, z, yaw, pitch }, time, () => { this.mode = 'walk'; this.floor = 0; this.pos.set(x, EYE, z); }); }
  /** Ends a flight at once, so that it can't land later and take the camera out of a home. */
  land() { const f = this.flight; this.flight = undefined; f?.done(); }
  private travel(to: Pose, time: number, land: () => void): Promise<void> {
    const from = this.pose(); while (to.yaw - from.yaw > Math.PI) from.yaw += 2 * Math.PI; while (to.yaw - from.yaw < -Math.PI) from.yaw -= 2 * Math.PI;
    this.endGuide(); this.walkTo = undefined; this.vel = { x: 0, z: 0, yaw: 0, pitch: 0, zoom: 0 }; const flat = Math.hypot(to.x - from.x, to.z - from.z), lift = Math.max(0, Math.min(flat * 0.22, 900) - Math.max(from.y, to.y) * 0.5);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || location.search.includes('test')) time = 0.01;
    this.flight?.done(); return new Promise((done) => { this.flight = { from, to, t: 0, time, lift, done: () => { land(); done(); } }; });
  }
  get flying() { return !!this.flight || !!this.film; }

  /** Put the camera somewhere exactly, used while driving and indoors. */
  place(x: number, y: number, z: number) { this.pos.set(x, y, z); }

  /**
   * Walks a route at an even pace, looking where it's going and ending on `yaw`. Resolves true on arrival,
   * or false if the visitor takes over. Dragging only looks around; the walk goes on.
   */
  guide(points: [number, number][], yaw?: number, pace = this.pace): Promise<boolean> {
    this.endGuide(); this.walkTo = undefined; const pts = [new THREE.Vector2(this.pos.x, this.pos.z), ...points.map(([x, z]) => new THREE.Vector2(x, z))].filter((p, i, a) => !i || p.distanceTo(a[i - 1]!) > 0.05), at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
    return new Promise((done) => { this.route = { pts, at, d: 0, v: 0, pace, yaw, done }; });
  }
  endGuide(arrived = false) { const r = this.route; this.route = undefined; r?.done(arrived); }
  get guided() { return !!this.route; }
  private along(r: Route, d: number, out: THREE.Vector2) { let i = 1; while (i < r.at.length - 1 && r.at[i]! < d) i++; if (r.pts.length < 2) return out.copy(r.pts[0]!); const a = r.at[i - 1]!, b = r.at[i]!; return out.lerpVectors(r.pts[i - 1]!, r.pts[i]!, clamp((d - a) / (b - a), 0, 1)); }

  /** Walking: a steady human pace that builds up and dies away, with a slight rise and fall at each step. */
  private stroll(dt: number, fwd: number, side: number, damp: number) {
    const s = Math.sin(this.yaw), co = Math.cos(this.yaw), push = Math.hypot(fwd, side);
    if (push > 0.1) this.endGuide(); if (CALM && this.route) { const r = this.route, p = r.pts[r.pts.length - 1]!; this.pos.set(p.x, this.floor + EYE, p.y); if (r.yaw !== undefined) this.yaw = r.yaw; this.endGuide(true); }
    const r = this.route, x0 = this.pos.x, z0 = this.pos.z; let x = x0, z = z0;
    if (r) {
      const end = r.at[r.at.length - 1]!, left = end - r.d; r.v += (Math.min(r.pace, 0.25 + left * 1.1) - r.v) * (1 - Math.exp(-dt * 2.4)); r.d = Math.min(end, r.d + r.v * dt); const p = this.along(r, r.d, new THREE.Vector2()), q = this.along(r, Math.min(end, r.d + 2.2), new THREE.Vector2()); x = p.x; z = p.y;
      if (performance.now() - this.lookedAt > 2500) { const ahead = p.distanceTo(q) > 0.5 ? Math.atan2(p.x - q.x, p.y - q.y) : this.yaw, want = r.yaw !== undefined && left < 2.4 ? r.yaw : ahead, k = 1 - Math.exp(-dt * 1.9); this.yaw += clamp(turn(this.yaw, want) * k, -1.5 * dt, 1.5 * dt); this.pitch += (-0.03 - this.pitch) * k; }
      if (left < 0.02 && (r.yaw === undefined || Math.abs(turn(this.yaw, r.yaw)) < 0.05 || performance.now() - this.lookedAt < 2500)) this.endGuide(true);
    } else {
      const v = (this.keys.has('shift') ? 2.6 : 1) * this.pace / Math.max(1, push); this.vel.z = this.vel.z * damp + fwd * v * (1 - damp); this.vel.x = this.vel.x * damp + side * v * (1 - damp);
      x += (-s * this.vel.z + co * this.vel.x) * dt; z += (-co * this.vel.z - s * this.vel.x) * dt;
      if (this.walkTo) { const wx = this.walkTo.x - x0, wz = this.walkTo.y - z0, l = Math.hypot(wx, wz); if (l < 0.3) this.walkTo = undefined; else { const m = Math.min(l, clamp(l * 0.9, 0.5, this.pace * (l > 15 ? 2.4 : 1.25)) * dt); x = x0 + (wx / l) * m; z = z0 + (wz / l) * m; } }
      if (this.collide) { const [a, b] = this.collide(x, z); if (Math.hypot(a - x, b - z) > 0.01) this.walkTo = undefined; x = a; z = b; }
      if (this.mode === 'walk') { const b = this.bounds; x = clamp(x, b.x - b.half, b.x + b.half); z = clamp(z, b.z - b.half, b.z + b.half); }
    }
    const step = Math.hypot(x - x0, z - z0), speed = dt > 0 ? step / dt : 0; this.gait += step / 0.74; const w = CALM ? 0 : Math.min(1, speed / 1.2);
    this.pos.set(x, this.floor + EYE, z); this.cam.position.set(x + co * Math.sin(this.gait * Math.PI) * 0.012 * w, this.pos.y - Math.abs(Math.sin(this.gait * Math.PI)) * 0.022 * w, z - s * Math.sin(this.gait * Math.PI) * 0.012 * w);
  }

  /** Plays a camera move made of key views, passing smoothly through each. Resolves false if the visitor touches the picture. */
  play(keys: Shot[]): Promise<boolean> { this.film?.done(false); this.endGuide(); this.flight?.done(); this.flight = undefined; this.mode = 'fly'; return new Promise((done) => { this.film = { keys, t: 0, done }; }); }
  stopFilm(finished = false) { const f = this.film; if (!f) return; this.film = undefined; f.done(finished); }
  get filming() { return !!this.film; }
  private frameOf(keys: Shot[], t: number): Shot {
    let i = 0; while (i < keys.length - 2 && keys[i + 1]!.t < t) i++; const a = keys[i]!, b = keys[i + 1]!, p = keys[Math.max(0, i - 1)]!, n = keys[Math.min(keys.length - 1, i + 2)]!, d = b.t - a.t, u = clamp((t - a.t) / d, 0, 1), u2 = u * u, u3 = u2 * u;
    const mix = (f: (s: Shot) => number) => { const va = f(a), vb = f(b), sl = (l: Shot, r: Shot) => (r.t === l.t ? 0 : (f(r) - f(l)) / (r.t - l.t)), flat = (x: number, y: number) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y)), ab = sl(a, b), ma = p === a ? 0 : flat(sl(p, a), ab), mb = n === b ? 0 : flat(ab, sl(b, n)); return (2 * u3 - 3 * u2 + 1) * va + (u3 - 2 * u2 + u) * d * ma + (-2 * u3 + 3 * u2) * vb + (u3 - u2) * d * mb; };
    return { t, x: mix((s) => s.x), y: mix((s) => s.y), z: mix((s) => s.z), dist: Math.exp(mix((s) => Math.log(s.dist))), yaw: mix((s) => s.yaw), pitch: mix((s) => s.pitch) };
  }

  /** Puts the visitor on a floor somewhere, facing a way. */
  stand(x: number, z: number, floor: number, yaw: number, pitch = -0.04) { this.endGuide(); this.walkTo = undefined; this.vel.x = this.vel.z = 0; this.floor = floor; this.pos.set(x, floor + EYE, z); this.yaw = yaw; this.pitch = pitch; }

  update(dt: number) {
    const c = this.cam;
    if (this.film) {
      const f = this.film, now = performance.now(); f.t += Math.min(0.4, (now - (f.at ?? now)) / 1000); f.at = now; // Real time, so a slow computer still gets a 26 second film
      const s = this.frameOf(f.keys, f.t), h = Math.cos(s.pitch) * s.dist; this.yaw = s.yaw; this.pitch = s.pitch; this.target.set(s.x, 0, s.z); this.dist = s.dist;
      c.position.set(s.x + Math.sin(s.yaw) * h, Math.max(1.5, s.y + Math.sin(-s.pitch) * s.dist), s.z + Math.cos(s.yaw) * h); if (f.t >= f.keys[f.keys.length - 1]!.t) this.stopFilm(true);
    } else if (this.flight) {
      const f = this.flight; f.t = Math.min(1, f.t + dt / f.time); const t = f.t, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // Height changes by ratio, so a dive from 10 km feels as even as one from 100 m.
      const y = Math.exp(lerp(Math.log(f.from.y), Math.log(f.to.y), e)), h = Math.abs(f.from.y - f.to.y) > 40 ? (y - f.from.y) / (f.to.y - f.from.y) : e;
      c.position.set(lerp(f.from.x, f.to.x, h), y + Math.sin(Math.PI * e) * f.lift, lerp(f.from.z, f.to.z, h)); this.yaw = lerp(f.from.yaw, f.to.yaw, e); this.pitch = lerp(f.from.pitch, f.to.pitch, e);
      if (f.t >= 1) { this.flight = undefined; this.yaw = f.to.yaw; this.pitch = f.to.pitch; f.done(); }
    } else {
      const k = this.keys, has = (...a: string[]) => (a.some((x) => k.has(x)) ? 1 : 0), fwd = has('w', 'arrowup') - has('s', 'arrowdown') - this.stick.y, side = has('d', 'arrowright') - has('a', 'arrowleft') + this.stick.x, turn = has('q') - has('e');
      const damp = Math.exp(-dt * 7), s = Math.sin(this.yaw), co = Math.cos(this.yaw);
      this.vel.yaw = this.vel.yaw * damp + turn * dt * 8; this.yaw += this.vel.yaw * dt;
      if (this.mode === 'fly') {
        const v = this.dist * 0.9; this.vel.z = this.vel.z * damp + fwd * dt * 7; this.vel.x = this.vel.x * damp + side * dt * 7;
        this.target.x += (-s * this.vel.z + co * this.vel.x) * v * dt; this.target.z += (-co * this.vel.z - s * this.vel.x) * v * dt;
        const b = this.bounds, pad = b.half + this.dist * 0.2; this.target.x = clamp(this.target.x, b.x - pad, b.x + pad); this.target.z = clamp(this.target.z, b.z - pad, b.z + pad);
        const p = this.orbit(this.target, this.dist, this.yaw, this.pitch); c.position.set(p.x, p.y, p.z);
      } else if (this.mode === 'walk' || this.mode === 'inside') this.stroll(dt, fwd, side, damp);
      else c.position.copy(this.pos);
    }
    c.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const near = this.mode === 'inside' ? 0.05 : clamp(c.position.y * 0.05, 0.12, 60), fov = this.mode === 'fly' || this.flight ? 46 : this.mode === 'inside' && this.cam.aspect < 0.8 ? 70 : 62; c.fov += (fov - c.fov) * Math.min(1, dt * 4);
    if (Math.abs(c.near - near) > near * 0.05 || c.fov !== fov) { c.near = near; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
  }
}
