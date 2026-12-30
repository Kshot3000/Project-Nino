// Plain numbers only, so this runs in a background worker without the 3D library.
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const col = (h) => [1, 3, 5].map((i) => linear(parseInt(h.slice(i, i + 2), 16) / 255));
/** Two full floors? Goes by the laser-measured eave where there is one, like the walkable streets do. */
export const twoFloors = (rects, h, roofs) => { const a = rects.map((q) => (q[2] - q[0]) * (q[3] - q[1])), o = roofs?.[a.indexOf(Math.max(...a))]; return o ? o[0] > 4.9 : h > 5.7; };
export const shade = (c, k) => c.map((v) => v * k);
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Collects flat faces into one mesh. "info" is (delay, tag, house number, night glow) and goes on every corner. */
export class Mesh3 {
  pos = []; nor = []; col = []; inf = []; idx = []; at = null; info = [0, 0, -1, 0];
  /** Everything added next is turned by r and moved to x, z. */
  place(x, z, r) { this.at = { x, z, s: Math.sin(r), c: Math.cos(r) }; return this; }
  face(pts, n, color, info = this.info) {
    const t = this.at, base = this.pos.length / 3, many = Array.isArray(color[0]);
    pts.forEach(([x, y, z], i) => {
      if (t) { this.pos.push(t.x + x * t.c + z * t.s, y, t.z - x * t.s + z * t.c); this.nor.push(n[0] * t.c + n[2] * t.s, n[1], -n[0] * t.s + n[2] * t.c); } else { this.pos.push(x, y, z); this.nor.push(...n); }
      this.col.push(...(many ? color[i] : color)); this.inf.push(...info);
    });
    // Wind each triangle to face its normal
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[0], pts[i], pts[i + 1]], u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]);
      const d = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
      this.idx.push(base, base + (d > 0 ? i : i + 1), base + (d > 0 ? i + 1 : i));
    }
  }
  /** "skip" names faces to leave out: x X y Y z Z, capital for the far side. */
  box(x0, y0, z0, x1, y1, z1, c, skip = 'y', info) {
    const low = shade(c, 0.86), wall = [low, low, c, c];
    if (!skip.includes('x')) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], wall, info);
    if (!skip.includes('X')) this.face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], wall, info);
    if (!skip.includes('z')) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], wall, info);
    if (!skip.includes('Z')) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], wall, info);
    if (!skip.includes('Y')) this.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], c, info);
    if (!skip.includes('y')) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], c, info);
  }
  /** Pitched roof over a rectangle. axis: 0 runs the ridge along x, 1 along z, nothing picks the long side. */
  roof([x0, z0, x1, z1], eave, rise, hip, c, wall, over = 0.45, info, plain, axis) {
    const X = axis == null ? x1 - x0 >= z1 - z0 : !axis, u0 = (X ? x0 : z0) - over, u1 = (X ? x1 : z1) + over, v0 = (X ? z0 : x0) - over, v1 = (X ? z1 : x1) + over, vm = (v0 + v1) / 2, h = (v1 - v0) / 2;
    const p = (u, y, v) => (X ? [u, y, v] : [v, y, u]), n = (u, y, v) => { const l = Math.hypot(u, y, v); return X ? [u / l, y / l, v / l] : [v / l, y / l, u / l]; };
    const lo = eave - 0.15, top = eave + rise, ins = hip ? Math.min(h, (u1 - u0) / 2 - 0.05) : 0, w = top - lo;
    for (const s of [-1, 1]) {
      const v = s < 0 ? v0 : v1, u = s < 0 ? u0 : u1, wu = u - s * over;
      this.face([p(u0, lo, v), p(u1, lo, v), p(u1 - ins, top, vm), p(u0 + ins, top, vm)], n(0, h, s * w), c, info);
      this.face([p(u0, lo - 0.18, v), p(u1, lo - 0.18, v), p(u1, lo, v), p(u0, lo, v)], n(0, 0, s), wall, plain);
      if (hip) { this.face([p(u, lo, v0), p(u, lo, v1), p(u - s * ins, top, vm)], n(s * w, ins, 0), c, info); this.face([p(u, lo - 0.18, v0), p(u, lo - 0.18, v1), p(u, lo, v1), p(u, lo, v0)], n(s, 0, 0), wall, plain); }
      else this.face([p(wu, eave - 0.05, v0 + over), p(wu, eave - 0.05, v1 - over), p(wu, top - 0.08, vm)], n(s, 0, 0), wall, plain);
    }
    if (!hip) for (const s of [-1, 1]) { const v = s < 0 ? v0 : v1; this.face([p(u0, lo - 0.02, v), p(u1, lo - 0.02, v), p(u1, top - 0.02, vm), p(u0, top - 0.02, vm)], n(0, -1, 0), wall, plain); }
  }
  build() { return { position: new Float32Array(this.pos), normal: new Float32Array(this.nor), color: new Float32Array(this.col), aInfo: new Float32Array(this.inf), index: new Uint32Array(this.idx) }; }
}
