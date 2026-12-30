// Turns one neighborhood's data into a scale model: ground, streets, houses and trees.
import { IcosahedronGeometry, InstancedMesh, Matrix4, Color, Quaternion, ShapeUtils, Vector2, Vector3, ConeGeometry, BufferAttribute, CylinderGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Mesh3, col, rng, shade } from './mesh.js';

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
      const rings = poly.map((f) => { const r = []; for (let i = 0; i < f.length; i += 2) r.push(new Vector2(f[i] / 10, f[i + 1] / 10)); return r; });
      if (rings[0].length < 3) continue;
      const base = m.pos.length / 3, all = rings.flat();
      for (const v of all) { m.pos.push(v.x, y, v.y); m.nor.push(0, 1, 0); m.col.push(...c); m.inf.push(delay(v.x, v.y), 0, -1, 0); }
      for (const [a, b, e] of ShapeUtils.triangulateShape(rings[0], rings.slice(1))) {
        const A = all[a], B = all[b], E = all[e], up = (B.x - A.x) * (E.y - A.y) - (B.y - A.y) * (E.x - A.x) < 0;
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
    const [k, x, z, r, h, rects, g, door] = b, R = rng(id * 131 + 7), dl = delay(x, z, R()), on = [dl, 0, id, 0], roofI = [dl, tags.get(id) ?? 0, id, 0];
    m.place(x, z, r); m.info = on;
    const wall = WALL[Math.floor(R() ** 1.5 * WALL.length)], roof = ROOF[Math.floor(R() * ROOF.length)];
    if (k === 4 || !rects.length) return big(m, b, BIG[Math.floor(R() * BIG.length)], on, R);
    const area = rects.map((q) => (q[2] - q[0]) * (q[3] - q[1])), main = area.indexOf(Math.max(...area)), tall = k === 2 ? Math.max(6, h - 1.5) : h > 5.7 ? 5.7 : k === 1 ? 2.4 : 2.95, hip = R() < 0.35;
    rects.forEach((q, i) => {
      const s = Math.min(q[2] - q[0], q[3] - q[1]), eave = i !== main && tall > 5 && k === 0 && area[i] < area[main] * 0.5 ? 2.95 : tall, rise = Math.min(s * 0.42, Math.max(s * 0.24, i === main ? h - eave : 0));
      m.box(q[0], 0, q[1], q[2], eave, q[3], wall, 'yY'); m.roof(q, eave, rise, hip, roof, k === 1 ? wall : WHITE, 0.45, roofI, on);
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
  const f = b[8]; if (!f) return; const h = Math.max(3.4, b[4]), pts = []; for (let i = 0; i < f.length; i += 2) pts.push(new Vector2(f[i] / 10, f[i + 1] / 10));
  if (ShapeUtils.area(pts) < 0) pts.reverse();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 0.3) return;
    const n = [(q.y - p.y) / l, 0, -(q.x - p.x) / l], low = shade(c, 0.84); m.face([[p.x, 0, p.y], [q.x, 0, q.y], [q.x, h, q.y], [p.x, h, p.y]], n, [low, low, c, c]);
    const count = Math.floor(l / 4.5), floors = Math.floor(h / 3.3);
    for (let y = 0; y < floors; y++) for (let j = 0; j < count; j++) { const t = (j + 0.5) / count, at = (s) => [p.x + (q.x - p.x) * t + ((q.x - p.x) / l) * s + n[0] * 0.1, p.y + (q.y - p.y) * t + ((q.y - p.y) / l) * s + n[2] * 0.1], [ax, az] = at(-1.2), [bx, bz] = at(1.2), Y = y * 3.3 + 1; m.face([[ax, Y, az], [bx, Y, bz], [bx, Y + 1.5, bz], [ax, Y + 1.5, az]], n, GLASS, [on[0], 0, on[2], R() < 0.5 ? 0.6 : 0]); }
  });
  const base = m.pos.length / 3; for (const [Y] of [[h]]) for (const p of pts) { const t = m.at; m.pos.push(t.x + p.x * t.c + p.y * t.s, Y, t.z - p.x * t.s + p.y * t.c); m.nor.push(0, 1, 0); m.col.push(...shade(WHITE, 0.93)); m.inf.push(...on); }
  for (const [i, j, k] of ShapeUtils.triangulateShape(pts, [])) m.idx.push(base + i, base + k, base + j);
}

function blob(seed, detail, sx, sy, y) {
  const g = new IcosahedronGeometry(1, detail), p = g.attributes.position, R = (x, y0, z) => 1 + 0.16 * Math.sin(x * 5 + seed) * Math.cos(z * 4 + y0 * 3 + seed);
  for (let i = 0; i < p.count; i++) { const v = new Vector3().fromBufferAttribute(p, i), k = R(v.x, v.y, v.z); p.setXYZ(i, v.x * k * sx, v.y * k * sy + y, v.z * k * sx); }
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new Vector3(p.getX(i) / sx, (p.getY(i) - y) / sy, p.getZ(i) / sx).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g;
}
const tint = (g, lo, hi) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); g.computeBoundingBox(); const { min, max } = g.boundingBox; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - min.y) / (max.y - min.y), k = lo + (hi - lo) * t; c.set([k, k, k], i * 3); } g.setAttribute('color', new BufferAttribute(c, 3)); return g.index ? g.toNonIndexed() : g; };
export function trees(d, mat, depth, share, near) {
  const trunk = () => tint(new CylinderGeometry(0.22, 0.3, 3, 5, 1, true).translate(0, 1.5, 0), 0.42, 0.42);
  const leafy = mergeGeometries([trunk(), tint(blob(1, near ? 2 : 1, 3.1, 2.9, 5.4), 0.74, 1.08), ...(near ? [tint(blob(4, 1, 2, 1.9, 7).translate(1.2, 0, 0.7), 0.82, 1.1)] : [])]);
  const fir = mergeGeometries([trunk(), ...[[2.6, 4.4, 3.4], [2, 3.8, 5.8], [1.3, 3, 8]].map(([r, h, y]) => tint(new ConeGeometry(r, h, 7, 1, true).translate(0, y, 0), 0.6, 1))]);
  const greens = ['#7fb95a', '#93c566', '#6aa955', '#a3cd70', '#8abd5f'].map((c) => new Color(c)), firs = ['#549471', '#5fa178'].map((c) => new Color(c)), groups = [[], []];
  d.t.forEach((t, i) => { if ((i * 0.61803) % 1 < share) groups[t[2] === 3 ? 1 : 0].push([t, i]); });
  const M = new Matrix4(), Q = new Quaternion(), up = new Vector3(0, 1, 0);
  return [leafy, fir].map((g, k) => {
    const list = groups[k], mesh = new InstancedMesh(g, mat, list.length); mesh.customDepthMaterial = depth;
    list.forEach(([t, i], n) => { const R = rng(i + 5), s = t[3] * (0.78 + R() * 0.3), pal = k ? firs : greens; mesh.setMatrixAt(n, M.compose(new Vector3(t[0], 0, t[1]), Q.setFromAxisAngle(up, R() * 6.3), new Vector3(s, s * (0.88 + R() * 0.3), s))); mesh.setColorAt(n, pal[Math.floor(R() * pal.length)]); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
  }).filter((m) => m.count);
}
