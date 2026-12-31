// Turns one neighborhood's data into the ground, streets, houses and fences of a scale model. Runs in a worker.
import earcut from 'three/src/extras/lib/earcut.js';
import { Mesh3, col, rng, shade, twoFloors } from './mesh.js';

/** Triangles of an outline with holes. Each ring is a list of [x, y]. */
const cut = (rings) => { const holes = []; let n = 0; rings.forEach((r, i) => { if (i) holes.push(n); n += r.length; }); const t = earcut(rings.flat(2), holes), out = []; for (let i = 0; i < t.length; i += 3) out.push([t[i], t[i + 1], t[i + 2]]); return out; };
const pairs = (f) => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i] / 10, f[i + 1] / 10]); return r; }, turnOf = (p) => p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0);

const WALL = ['#fbfaf7', '#f3f5f4', '#f7eddc', '#dfe8ec', '#e9ede2', '#e8b9a0', '#d99a80', '#f5f1ea'].map(col), ROOF = ['#7f90a6', '#a39085', '#a3b2c0', '#6c7e95', '#b8a394', '#8c9cad'].map(col);
const DOOR = ['#e8452c', '#1f4e79', '#ffc93c', '#2f6b52', '#27313d'].map(col), GLASS = col('#6f8ea8'), WHITE = col('#ffffff'), BIG = ['#e6d9cb', '#d9a58c', '#eef0f0', '#cfd8de'].map(col);
const LAWN = col('#c3d8a6'), ROAD = col('#d3d7da'), WALK = col('#e9e7e0'), DRIVE = col('#d6d8d9'), PITCH = col('#a9d089'), WATER = col('#6cb8e6'), GRAVEL = col('#c4b9ab'), BASE = col('#f4f3ef'), RAIL = col('#8d8a88');
export const HALF = 560;
const delay = (x, z, r = 0) => Math.min(1, Math.hypot(x, z) / 790) + r * 0.14;

/** Where a point of a house stands in the neighborhood. */
export const out = (b, x, z) => [b[1] + x * Math.cos(b[3]) + z * Math.sin(b[3]), b[2] - x * Math.sin(b[3]) + z * Math.cos(b[3])];

export function ground(d) {
  const m = new Mesh3(), H = HALF;
  m.face([[-H, 0, -H], [H, 0, -H], [H, 0, H], [-H, 0, H]], [0, 1, 0], LAWN);
  const side = shade(BASE, 0.9), deep = shade(BASE, 0.62);
  for (const [a, b, n] of [[[-H, -H], [H, -H], [0, 0, -1]], [[-H, H], [H, H], [0, 0, 1]], [[-H, -H], [-H, H], [-1, 0, 0]], [[H, -H], [H, H], [1, 0, 0]]]) {
    m.face([[a[0], -5, a[1]], [b[0], -5, b[1]], [b[0], 0, b[1]], [a[0], 0, a[1]]], n, shade(LAWN, 0.72));
    m.face([[a[0], -34, a[1]], [b[0], -34, b[1]], [b[0], -5, b[1]], [a[0], -5, a[1]]], n, [deep, deep, side, side]);
  }
  const flat = (list, y, c) => {
    for (const poly of list) {
      const rings = poly.map(pairs);
      if (rings[0].length < 3) continue;
      const base = m.pos.length / 3, all = rings.flat();
      for (const v of all) { m.pos.push(v[0], y, v[1]); m.nor.push(0, 1, 0); m.col.push(...c); m.inf.push(delay(v[0], v[1]), 0, -1, 0); }
      for (const [a, b, e] of cut(rings)) {
        const A = all[a], B = all[b], E = all[e], up = (B[0] - A[0]) * (E[1] - A[1]) - (B[1] - A[1]) * (E[0] - A[0]) < 0;
        m.idx.push(base + a, base + (up ? b : e), base + (up ? e : b));
      }
    }
  };
  flat(d.pitch, 0.06, PITCH); flat(d.water, 0.08, WATER); flat(d.ballast, 0.1, GRAVEL); flat(d.walk, 0.14, WALK); flat(d.drive, 0.18, DRIVE); flat(d.road, 0.22, ROAD);
  for (const f of d.rail) for (let i = 0; i < f.length - 2; i += 2) {
    const [x, z, X, Z] = [f[i] / 10, f[i + 1] / 10, f[i + 2] / 10, f[i + 3] / 10], l = Math.hypot(X - x, Z - z) || 1, nx = -(Z - z) / l, nz = (X - x) / l;
    for (const s of [-0.75, 0.75]) m.face([[-0.14], [0.14]].flatMap(([o], k) => (k ? [[X, Z], [x, z]] : [[x, z], [X, Z]]).map(([a, b]) => [a + nx * (s + o), 0.42, b + nz * (s + o)])), [0, 1, 0], RAIL, [delay(x, z), 0, -1, 0]);
  }
  return m.build();
}

export function houses(d) {
  const m = new Mesh3(), tags = new Map(); d.sold.forEach((s) => tags.set(s[0], 2)); d.sale.forEach((s) => tags.set(s.b, 1));
  d.b.forEach((b, id) => {
    const [k, x, z, r, h, rects, g, door, scan] = b, R = rng(id * 131 + 7), dl = delay(x, z, R()), on = [dl, 0, id, 0], roofI = [dl, tags.get(id) ?? 0, id, 0];
    m.place(x, z, r); m.info = on;
    const wall = WALL[Math.floor(R() ** 1.5 * WALL.length)], roof = ROOF[Math.floor(R() * ROOF.length)];
    if (k === 4 || !rects.length) return big(m, b, BIG[Math.floor(R() * BIG.length)], on, R);
    const area = rects.map((q) => (q[2] - q[0]) * (q[3] - q[1])), main = area.indexOf(Math.max(...area)), tall = k === 2 ? Math.max(6, h - 1.5) : k === 1 ? 2.4 : twoFloors(rects, h, scan) ? 5.7 : 2.95, hip = R() < 0.35;
    rects.forEach((q, i) => {
      const o = scan?.[i], s = Math.min(q[2] - q[0], q[3] - q[1]), eave = o ? Math.max(k === 1 ? 2.3 : 2.7, o[0]) : i !== main && tall > 5 && k === 0 && area[i] < area[main] * 0.5 ? 2.95 : tall, rise = o ? Math.max(o[3] === 2 ? 0.25 : 0.5, o[1] - eave) : Math.min(s * 0.42, Math.max(s * 0.24, i === main ? h - eave : 0));
      m.box(q[0], 0, q[1], q[2], eave, q[3], wall, 'yY'); m.roof(q, eave, rise, o ? o[3] === 1 : hip, roof, k === 1 ? wall : WHITE, 0.45, roofI, on, o ? o[2] : undefined);
      if (k === 1) return;
      const floors = Math.max(1, Math.round(eave / 2.85));
      for (const [ax, at, dir, a, c] of [[0, q[3], 1, q[0], q[2]], [0, q[1], -1, q[0], q[2]], [1, q[2], 1, q[1], q[3]], [1, q[0], -1, q[1], q[3]]]) {
        const n = Math.floor((c - a - 0.6) / 2.9); if (n < 1) continue;
        for (let f = 0; f < floors; f++) for (let j = 0; j < n; j++) {
          const u = a + ((c - a) * (j + 0.5)) / n, y = f * 2.8 + 1.05; if (!f && !ax && dir > 0 && ((g && Math.abs(u - g[0]) < g[2] / 2 + 0.7) || (door && Math.abs(u - door[0]) < 1.2))) continue;
          const o = at + dir * 0.09, lit = R() < 0.62 ? 0.55 + R() * 0.45 : 0, P = (U, Y) => (ax ? [o, Y, U] : [U, Y, o]);
          m.face([P(u - 0.62, y), P(u + 0.62, y), P(u + 0.62, y + 1.25), P(u - 0.62, y + 1.25)], ax ? [dir, 0, 0] : [0, 0, dir], GLASS, [dl, 0, id, lit]);
        }
      }
    });
    if (g) { const [gx, gz, gw] = g; m.face([[gx - gw / 2, 0.05, gz + 0.1], [gx + gw / 2, 0.05, gz + 0.1], [gx + gw / 2, 2.2, gz + 0.1], [gx - gw / 2, 2.2, gz + 0.1]], [0, 0, 1], shade(WHITE, 0.93)); }
    if (door) { const [dx, dz] = door; m.box(dx - 0.55, 0.1, dz, dx + 0.55, 2.25, dz + 0.12, DOOR[Math.floor(R() * DOOR.length)], 'yz'); m.box(dx - 1, 0, dz, dx + 1, 0.18, dz + 1.2, WALK, 'yz'); }
    if (k === 0 && R() < 0.4) { const q = rects[main], cx = q[0] + (q[2] - q[0]) * (0.25 + R() * 0.5), cz = (q[1] + q[3]) / 2; m.box(cx - 0.4, tall, cz - 0.4, cx + 0.4, h + 1, cz + 0.4, col('#c9826a')); }
  });
  return m.build();
}

function big(m, b, c, on, R) {
  const f = b[9]; if (!f) return; const h = Math.max(3.4, b[4]), pts = pairs(f);
  if (turnOf(pts) < 0) pts.reverse();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.3) return;
    const n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], low = shade(c, 0.84); m.face([[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]]], n, [low, low, c, c]);
    const count = Math.floor(l / 4.5), floors = Math.floor(h / 3.3);
    for (let y = 0; y < floors; y++) for (let j = 0; j < count; j++) { const t = (j + 0.5) / count, at = (s) => [p[0] + (q[0] - p[0]) * t + ((q[0] - p[0]) / l) * s + n[0] * 0.1, p[1] + (q[1] - p[1]) * t + ((q[1] - p[1]) / l) * s + n[2] * 0.1], [ax, az] = at(-1.2), [bx, bz] = at(1.2), Y = y * 3.3 + 1; m.face([[ax, Y, az], [bx, Y, bz], [bx, Y + 1.5, bz], [ax, Y + 1.5, az]], n, GLASS, [on[0], 0, on[2], R() < 0.5 ? 0.6 : 0]); }
  });
  const base = m.pos.length / 3; for (const [Y] of [[h]]) for (const p of pts) { const t = m.at; m.pos.push(t.x + p[0] * t.c + p[1] * t.s, Y, t.z - p[0] * t.s + p[1] * t.c); m.nor.push(0, 1, 0); m.col.push(...shade(WHITE, 0.93)); m.inf.push(...on); }
  for (const [i, j, k] of cut([pts])) m.idx.push(base + i, base + k, base + j);
}

/** Fences and hedges on the real lot lines: [kind, x, z, turn, width] five numbers at a time. */
export function fences(list) {
  const m = new Mesh3(), looks = [[1.8, 1.21, 0.05, col('#cdb497')], [1.05, 1.21, 0.05, col('#ffffff')], [1.3, 1.1, 0.42, col('#7ba95f')], [1.8, 0.6, 0.05, col('#cdb497')]];
  for (let i = 0; i < list.length; i += 5) { const [tall, half, deep, c] = looks[list[i]], x = list[i + 1] / 10, z = list[i + 2] / 10, w = (half * list[i + 4]) / 100; m.place(x, z, list[i + 3] / 100); m.info = [delay(x, z, 0.5), 0, 1e6, 0]; m.box(-w, 0, -deep, w, tall, deep, c, 'yxX'); }
  return m.build();
}
