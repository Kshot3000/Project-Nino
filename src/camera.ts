import * as THREE from 'three';
import { clamp, lerp } from './util';

export type Mode = 'fly' | 'walk' | 'drive' | 'inside';
interface Pose { x: number; y: number; z: number; yaw: number; pitch: number }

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
  private down = { x: 0, y: 0, t: 0, moved: false, button: 0 }; hold = false; busy = false;
  bounds = { x: 0, z: 0, half: 9000, min: 25, max: 22000 };
  onTap: (x: number, y: number) => void = () => {}; onHover: (x: number, y: number) => void = () => {}; onMove: () => void = () => {};
  collide?: (x: number, z: number) => [number, number];

  constructor(private el: HTMLElement) {
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.ptr.size === 1) this.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, button: e.button }; else this.down.moved = true; });
    el.addEventListener('pointermove', (e) => this.drag(e));
    const up = (e: PointerEvent) => { if (!this.ptr.delete(e.pointerId)) return; if (e.type === 'pointerup' && !this.down.moved && this.ptr.size === 0 && this.down.button === 0 && performance.now() - this.down.t < 500) this.onTap(e.clientX, e.clientY); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.flight) return; const k = clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160); if (this.mode === 'fly') this.zoom(Math.exp(k * 0.0014), e.clientX, e.clientY); else if (this.mode === 'walk') this.vel.z -= k * 0.02; this.onMove(); }, { passive: false });
    addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase(); if (/^(arrow|[wasdqe]$)/.test(k)) { if ((e.target as HTMLElement).tagName !== 'BUTTON') e.preventDefault(); this.keys.add(k); this.walkTo = undefined; this.onMove(); } });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => this.keys.clear());
  }

  private drag(e: PointerEvent) {
    const p = this.ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.onHover(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; if (!this.down.moved && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 6) return;
    if (!this.down.moved) { this.down.moved = true; this.onMove(); }
    if (this.flight) { p.x = e.clientX; p.y = e.clientY; return; }
    if (this.mode !== 'fly') { const s = (this.cam.fov / 50) * 0.0042; this.yaw += dx * s; this.pitch = clamp(this.pitch + dy * s, -1.2, 1.1); }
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
  strollTo(x: number, z: number) { this.walkTo = new THREE.Vector2(x, z); }

  private pose(): Pose { return { x: this.cam.position.x, y: this.cam.position.y, z: this.cam.position.z, yaw: this.yaw, pitch: this.pitch }; }
  private orbit(t: THREE.Vector3, dist: number, yaw: number, pitch: number): Pose { const h = Math.cos(pitch) * dist; return { x: t.x + Math.sin(yaw) * h, y: Math.max(1.7, Math.sin(-pitch) * dist), z: t.z + Math.cos(yaw) * h, yaw, pitch }; }

  flyTo(o: { x: number; z: number; dist: number; yaw?: number; pitch?: number }, time = 2.2): Promise<void> {
    const t = new THREE.Vector3(o.x, 0, o.z), yaw = o.yaw ?? this.yaw, pitch = o.pitch ?? -0.7;
    return this.travel(this.orbit(t, o.dist, yaw, pitch), time, () => { this.mode = 'fly'; this.target.copy(t); this.dist = o.dist; });
  }
  walkAt(x: number, z: number, yaw: number, pitch = 0.02, time = 2.2): Promise<void> { return this.travel({ x, y: 1.7, z, yaw, pitch }, time, () => { this.mode = 'walk'; this.pos.set(x, 1.7, z); }); }
  private travel(to: Pose, time: number, land: () => void): Promise<void> {
    const from = this.pose(); while (to.yaw - from.yaw > Math.PI) from.yaw += 2 * Math.PI; while (to.yaw - from.yaw < -Math.PI) from.yaw -= 2 * Math.PI;
    this.walkTo = undefined; this.vel = { x: 0, z: 0, yaw: 0, pitch: 0, zoom: 0 }; const flat = Math.hypot(to.x - from.x, to.z - from.z), lift = Math.max(0, Math.min(flat * 0.22, 900) - Math.max(from.y, to.y) * 0.5);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || location.search.includes('test')) time = 0.01;
    this.flight?.done(); return new Promise((done) => { this.flight = { from, to, t: 0, time, lift, done: () => { land(); done(); } }; });
  }
  get flying() { return !!this.flight; }

  /** Put the camera somewhere exactly, used while driving and indoors. */
  place(x: number, y: number, z: number) { this.pos.set(x, y, z); }

  update(dt: number) {
    const c = this.cam;
    if (this.flight) {
      const f = this.flight; f.t = Math.min(1, f.t + dt / f.time); const t = f.t, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // Height changes by ratio, so a dive from 10 km feels as even as one from 100 m.
      const y = Math.exp(lerp(Math.log(f.from.y), Math.log(f.to.y), e)), h = Math.abs(f.from.y - f.to.y) > 40 ? (y - f.from.y) / (f.to.y - f.from.y) : e;
      c.position.set(lerp(f.from.x, f.to.x, h), y + Math.sin(Math.PI * e) * f.lift, lerp(f.from.z, f.to.z, h)); this.yaw = lerp(f.from.yaw, f.to.yaw, e); this.pitch = lerp(f.from.pitch, f.to.pitch, e);
      if (f.t >= 1) { this.flight = undefined; this.yaw = f.to.yaw; this.pitch = f.to.pitch; f.done(); }
    } else {
      const k = this.keys, has = (...a: string[]) => (a.some((x) => k.has(x)) ? 1 : 0), fwd = has('w', 'arrowup') - has('s', 'arrowdown') + (this.hold ? 1 : 0), side = has('d', 'arrowright') - has('a', 'arrowleft'), turn = has('q') - has('e');
      const damp = Math.exp(-dt * 7), s = Math.sin(this.yaw), co = Math.cos(this.yaw);
      this.vel.yaw = this.vel.yaw * damp + turn * dt * 8; this.yaw += this.vel.yaw * dt;
      if (this.mode === 'fly') {
        const v = this.dist * 0.9; this.vel.z = this.vel.z * damp + fwd * dt * 7; this.vel.x = this.vel.x * damp + side * dt * 7;
        this.target.x += (-s * this.vel.z + co * this.vel.x) * v * dt; this.target.z += (-co * this.vel.z - s * this.vel.x) * v * dt;
        const b = this.bounds, pad = b.half + this.dist * 0.2; this.target.x = clamp(this.target.x, b.x - pad, b.x + pad); this.target.z = clamp(this.target.z, b.z - pad, b.z + pad);
        const p = this.orbit(this.target, this.dist, this.yaw, this.pitch); c.position.set(p.x, p.y, p.z);
      } else if (this.mode === 'walk') {
        const v = 3.4; this.vel.z = this.vel.z * damp + fwd * v * dt * 7; this.vel.x = this.vel.x * damp + side * v * dt * 7;
        let dx = (-s * this.vel.z + co * this.vel.x) * dt, dz = (-co * this.vel.z - s * this.vel.x) * dt;
        if (this.walkTo) { const wx = this.walkTo.x - this.pos.x, wz = this.walkTo.y - this.pos.z, l = Math.hypot(wx, wz); if (l < 0.4) this.walkTo = undefined; else { const m = Math.min(l, clamp(l * 1.2, 2.5, 12) * dt); dx = (wx / l) * m; dz = (wz / l) * m; } }
        let x = this.pos.x + dx, z = this.pos.z + dz; if (this.collide) { const [a, b] = this.collide(x, z); if (Math.hypot(a - x, b - z) > 0.01) this.walkTo = undefined; x = a; z = b; }
        const b = this.bounds; this.pos.set(clamp(x, b.x - b.half, b.x + b.half), 1.7, clamp(z, b.z - b.half, b.z + b.half)); c.position.copy(this.pos);
      } else c.position.copy(this.pos);
    }
    c.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const near = this.mode === 'inside' ? 0.05 : clamp(c.position.y * 0.05, 0.12, 60), fov = this.mode === 'fly' || this.flight ? 46 : 62; c.fov += (fov - c.fov) * Math.min(1, dt * 4);
    if (Math.abs(c.near - near) > near * 0.05 || c.fov !== fov) { c.near = near; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
  }
}
