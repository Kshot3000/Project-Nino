import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Building, Flat, PlaceData, Poly, Quality, Season } from '../types';
import { pick, rng } from '../util';
import { Batch, rgb, type V3 } from './batch';
import { buildHouses } from './houses';
import type { Materials } from './materials';
import { textTexture } from './textures';
import { Props, YARD, type Models, type Prop } from './props';
import { Trees, type TreeModels } from './trees';

const Y = { lawn: 0.1, road: 0, walk: 0.13, drive: 0.115, pitch: 0.11, water: -0.35, ballast: 0.16 };

/** Triangulate the ground pieces of one kind into a single mesh with metre-based texture coordinates. */
function flat(polys: Poly[], y: number, tile: number, mat: THREE.Material): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const p of polys) {
    const rings = p.map((r) => { const o: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i]! / 100, r[i + 1]! / 100)); return o; });
    const at = pos.length / 3, tris = THREE.ShapeUtils.triangulateShape(rings[0]!, rings.slice(1));
    for (const r of rings) for (const v of r) { pos.push(v.x, y, v.y); uv.push(v.x / tile, v.y / tile); }
    for (const [a, b, c] of tris as [number, number, number][]) {
      const A = at + a, B = at + b, C = at + c, cross = (pos[B * 3]! - pos[A * 3]!) * (pos[C * 3 + 2]! - pos[A * 3 + 2]!) - (pos[B * 3 + 2]! - pos[A * 3 + 2]!) * (pos[C * 3]! - pos[A * 3]!);
      if (cross > 0) idx.push(A, C, B); else idx.push(A, B, C);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}

function curbs(rings: Flat[], half: number): THREE.BufferGeometry {
  const b = new Batch(1), col = rgb('#c9c5bb');
  for (const r of rings) for (let i = 0, n = r.length / 2; i < n; i++) {
    const j = (i + 1) % n, x0 = r[i * 2]! / 100, z0 = r[i * 2 + 1]! / 100, x1 = r[j * 2]! / 100, z1 = r[j * 2 + 1]! / 100;
    if ((Math.abs(x0) > half - 0.1 && Math.abs(x1) > half - 0.1) || (Math.abs(z0) > half - 0.1 && Math.abs(z1) > half - 0.1)) continue;
    const l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.05) continue; const nx = ((z1 - z0) / l) * 0.09, nz = (-(x1 - x0) / l) * 0.09;
    b.face([[x0 + nx, -0.02, z0 + nz], [x1 + nx, -0.02, z1 + nz], [x1 + nx, 0.14, z1 + nz], [x0 + nx, 0.14, z0 + nz]], [nx, 0, nz], col);
    b.face([[x0 - nx, -0.02, z0 - nz], [x1 - nx, -0.02, z1 - nz], [x1 - nx, 0.14, z1 - nz], [x0 - nx, 0.14, z0 - nz]], [-nx, 0, -nz], col);
    b.face([[x0 + nx, 0.14, z0 + nz], [x1 + nx, 0.14, z1 + nz], [x1 - nx, 0.14, z1 - nz], [x0 - nx, 0.14, z0 - nz]], [0, 1, 0], col);
  }
  return b.geometry();
}

/** A polyline you can ask for a point at a distance along it. */
export class Track {
  readonly pts: [number, number][] = []; readonly at: number[] = [0]; readonly length: number;
  constructor(f: Flat, scale = 0.1) {
    for (let i = 0; i < f.length; i += 2) this.pts.push([f[i]! * scale, f[i + 1]! * scale]);
    for (let i = 1; i < this.pts.length; i++) this.at.push(this.at[i - 1]! + Math.hypot(this.pts[i]![0] - this.pts[i - 1]![0], this.pts[i]![1] - this.pts[i - 1]![1]));
    this.length = this.at[this.at.length - 1]!;
  }
  sample(d: number): { x: number; z: number; a: number } {
    d = Math.min(this.length - 0.001, Math.max(0, d)); let i = 1; while (i < this.at.length - 1 && this.at[i]! < d) i++;
    const p = this.pts[i - 1]!, q = this.pts[i]!, t = (d - this.at[i - 1]!) / (this.at[i]! - this.at[i - 1]! || 1);
    return { x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, a: Math.atan2(q[0] - p[0], q[1] - p[1]) };
  }
  nearest(x: number, z: number): { d: number; off: number } {
    let best = { d: 0, off: 1e9 };
    for (let i = 1; i < this.pts.length; i++) {
      const [ax, az] = this.pts[i - 1]!, [bx, bz] = this.pts[i]!, l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)), off = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
      if (off < best.off) best = { d: this.at[i - 1]! + Math.sqrt(l2) * t, off };
    }
    return best;
  }
}

function markings(d: PlaceData): THREE.BufferGeometry {
  const b = new Batch(1), white = rgb('#e9e8e2'), yellow = rgb('#d9a92e'), y = 0.015;
  const strip = (t: Track, a: number, e: number, off: number, w: number, c: V3) => {
    let s = a; while (s < e - 0.05) {
      const n = Math.min(e, s + 6), p = t.sample(s), q = t.sample(n), px = Math.cos(p.a), pz = -Math.sin(p.a), qx = Math.cos(q.a), qz = -Math.sin(q.a);
      b.face([[p.x + px * (off - w), y, p.z + pz * (off - w)], [p.x + px * (off + w), y, p.z + pz * (off + w)], [q.x + qx * (off + w), y, q.z + qz * (off + w)], [q.x + qx * (off - w), y, q.z + qz * (off - w)]], [0, 1, 0], c); s = n;
    }
  };
  for (const [, cls, pts] of d.lines) {
    if (!['tertiary', 'secondary', 'primary'].includes(cls)) continue;
    const t = new Track(pts), wide = cls !== 'tertiary'; if (t.length < 25) continue;
    strip(t, 9, t.length - 9, 0.14, 0.05, yellow); strip(t, 9, t.length - 9, -0.14, 0.05, yellow);
    if (wide) for (const o of [-3.3, 3.3]) for (let s = 10; s < t.length - 12; s += 12) strip(t, s, s + 3, o, 0.055, white);
  }
  for (const [x, z, a, h] of d.cross) for (let o = -h + 0.5; o < h - 0.2; o += 1.15) {
    const ux = Math.cos(a), uz = Math.sin(a), cx = x - uz * o, cz = z + ux * o;
    b.face([[cx - ux * 1.4 + uz * 0.27, y, cz - uz * 1.4 - ux * 0.27], [cx + ux * 1.4 + uz * 0.27, y, cz + uz * 1.4 - ux * 0.27], [cx + ux * 1.4 - uz * 0.27, y, cz + uz * 1.4 + ux * 0.27], [cx - ux * 1.4 - uz * 0.27, y, cz - uz * 1.4 + ux * 0.27]], [0, 1, 0], white);
  }
  // Joints between sidewalk slabs, square to the street, left out wherever another street crosses
  const n = Math.ceil(d.half * 2), road = new Uint8Array(n * n), grey = rgb('#8f8b82');
  const tracks = d.lines.filter((l) => l[1] !== 'service' && l[1] !== 'unknown').map((l) => ({ t: new Track(l[2]), walk: ['residential', 'tertiary', 'unclassified'].includes(l[1]) }));
  for (const { t } of tracks) for (let s = 0; s < t.length; s += 1) { const p = t.sample(s); for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const u = Math.floor(p.x + d.half + i), v = Math.floor(p.z + d.half + j); if (u >= 0 && v >= 0 && u < n && v < n && i * i + j * j < 25) road[v * n + u] = 1; } }
  for (const { t, walk } of tracks) if (walk) for (let s = 1; s < t.length; s += 1.5) for (const o of [-7.1, 7.1]) {
    const p = t.sample(s), c = Math.cos(p.a), q = -Math.sin(p.a), x = p.x + c * o, z = p.z + q * o, u = Math.floor(x + d.half), v = Math.floor(z + d.half); if (u < 0 || v < 0 || u >= n || v >= n || road[v * n + u]) continue;
    const fx = -q * 0.012, fz = c * 0.012, Y0 = 0.134; b.face([[x - c * 0.68 - fx, Y0, z - q * 0.68 - fz], [x + c * 0.68 - fx, Y0, z + q * 0.68 - fz], [x + c * 0.68 + fx, Y0, z + q * 0.68 + fz], [x - c * 0.68 + fx, Y0, z - q * 0.68 + fz]], [0, 1, 0], grey);
  }
  return b.geometry();
}

function paint(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const n = g.getAttribute('position').count, c = rgb(hex), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g;
}
const join = (l: THREE.BufferGeometry[]) => mergeGeometries(l)!;

/** Two body shapes; the paint colour comes from the instance, so painted parts are white here. */
function carGeometry(suv: boolean): THREE.BufferGeometry {
  const H = suv ? 1.72 : 1.42, belt = suv ? 1.02 : 0.88, prof = (pts: [number, number][], w: number, bevel: number) => {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
    return g.translate(0, 0, -(w - bevel * 2) / 2).rotateY(-Math.PI / 2);
  };
  const body = prof([[-2.2, 0.34], [2.2, 0.34], [2.26, 0.62], [2.1, belt - 0.14], [1.0, belt], [-2.05, belt + 0.04], [-2.26, 0.7]], 1.8, 0.07);
  const back = suv ? -2.0 : -1.75, cabin = prof([[1.0, belt - 0.02], [0.25, H - 0.07], [back + 0.5, H - 0.05], [back, belt]], 1.58, 0.06), roof = new THREE.BoxGeometry(1.3, 0.07, 0.2 - back - 0.65).translate(0, H + 0.02, (0.2 + back + 0.55) / 2);
  const parts = [paint(body, '#ffffff'), paint(cabin, '#14181c'), paint(roof, '#ffffff')];
  for (const x of [-0.84, 0.84]) for (const z of [-1.38, 1.4]) {
    parts.push(paint(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14).rotateZ(Math.PI / 2).translate(x, 0.34, z), '#121212'), paint(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 8).rotateZ(Math.PI / 2).translate(x, 0.34, z), '#9fa3a6'));
  }
  for (const x of [-0.62, 0.62]) { parts.push(paint(new THREE.BoxGeometry(0.4, 0.14, 0.06).translate(x, 0.68, 2.27), '#fff8e6'), paint(new THREE.BoxGeometry(0.36, 0.16, 0.06).translate(x, 0.76, -2.24), '#8e1414')); }
  return join(parts.map((p) => { for (const n of Object.keys(p.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) p.deleteAttribute(n); return p; }));
}
const PAINT = ['#e8e9ea', '#17191c', '#8b9096', '#5a6067', '#8c1f1c', '#1f3f66', '#c3bfb4', '#2f4538', '#39424d'];

export interface Ray { o: THREE.Vector3; d: THREE.Vector3 }

export class Place {
  readonly group = new THREE.Group(); readonly tracks: { name: string; cls: string; t: Track }[];
  private lines?: THREE.LineSegments; private wire = new THREE.LineBasicMaterial({ color: '#22262a', transparent: true, opacity: 0.75 }); private trees: Trees; private moving: { t: Track; d: number; v: number; dir: 1 | -1; p?: Prop }[] = []; private fleet: Prop[] = []; private doors: Prop[]; private yard: Prop[] = []; private simple: THREE.InstancedMesh[] = []; private props: Props; private reach: number; private train?: { m: THREE.InstancedMesh; t: Track; d: number };
  private lampGlow?: THREE.Points; private pools?: THREE.Mesh; readonly lawn: THREE.Mesh; private own: THREE.Texture[] = [];

  constructor(readonly data: PlaceData, private m: Materials, q: Quality, trainStation: boolean, models: TreeModels | null, props: Models) {
    const d = data, g = this.group, r = rng(d.buildings.length); g.position.set(d.x, 0, d.z);
    this.lawn = flat(d.lawn, Y.lawn, 1.6, m.lawn);
    g.add(this.lawn, flat(d.road, Y.road, 3, m.road), flat(d.walk, Y.walk, 2.5, m.walk), flat(d.drive, Y.drive, 3, m.drive), flat(d.pitch, Y.pitch, 4, m.pitch), flat(d.water, Y.water, 1, m.water), flat(d.ballast, Y.ballast, 1.5, m.ballast));
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = false) => { const x = new THREE.Mesh(geo, mat); x.receiveShadow = true; x.castShadow = cast; g.add(x); return x; };
    add(curbs(d.curb, d.half), m.trim); add(markings(d), m.paint);
    this.tracks = d.lines.map(([name, cls, p]) => ({ name, cls, t: new Track(p) })).filter((x) => x.t.length > 20);
    const older = ['downtown-palatine', 'arlington-heights', 'mount-prospect'].includes(d.id), h = buildHouses(d.buildings, d.half, m, q, older, d.id.length * 1009);
    g.add(h.group); this.trees = new Trees(d.trees, h.shrubs, m, q, models); g.add(this.trees.group);
    this.doors = h.doors; this.reach = q.mobile ? 45 : 110; this.props = new Props(props, [...props.keys()], q.mobile ? 24 : 90); g.add(this.props.group);
    this.yards(); this.furniture(r); this.rails(trainStation); this.cars(r, q);
  }

  private furniture(r: () => number) {
    const d = this.data, g = this.group, m = this.m, iron = new Batch(1), glow = new Batch(1), pole = rgb('#3d4442'), pts: number[] = [];
    for (const [x, z, a] of d.lamps) {
      iron.frame(x, z, a); glow.frame(x, z, a);
      iron.box(-0.06, 0, -0.06, 0.06, 6.4, 0.06, pole); iron.box(-0.045, 6.3, 0, 0.045, 6.4, 1.7, pole, ''); iron.box(-0.13, 6.25, 1.4, 0.13, 6.38, 2.05, pole, ''); glow.box(-0.1, 6.2, 1.45, 0.1, 6.25, 2.0, pole, 'Y');
      pts.push(x + Math.sin(a) * 1.7, 6.1, z + Math.cos(a) * 1.7);
    }
    for (const [x, z] of d.signals) { iron.frame(x + 5.5, z + 5.5, 0); iron.box(-0.09, 0, -0.09, 0.09, 6, 0.09, pole); iron.box(-5, 5.85, -0.06, 0, 5.97, 0.06, pole, ''); for (const u of [-4.4, -1.8]) { iron.box(u - 0.17, 4.95, -0.16, u + 0.17, 5.95, 0.16, rgb('#20211f'), ''); iron.box(u - 0.09, 5.1, 0.16, u + 0.09, 5.28, 0.2, rgb('#1fe08a'), ''); iron.box(u - 0.09, 5.1, -0.2, u + 0.09, 5.28, -0.16, rgb('#1fe08a'), ''); } }
    for (const [x, z] of d.signs) { iron.frame(x, z, 0); iron.box(-0.03, 0, -0.03, 0.03, 3.15, 0.03, rgb('#9ba19f')); }
    // Mailboxes near front walks
    for (const b of d.buildings) if (b.k === 'h' && b.d && r() < 0.35) { iron.frame(b.x, b.z, b.r); const u = b.d[0] + 0.9, v = b.d[1] + 6; iron.box(u - 0.04, 0, v - 0.04, u + 0.04, 1.02, v + 0.04, rgb('#6d5a45')); iron.box(u - 0.09, 1.02, v - 0.22, u + 0.09, 1.24, v + 0.22, rgb('#22252a'), ''); }
    const im = new THREE.Mesh(iron.geometry(), m.trim); im.castShadow = im.receiveShadow = true; g.add(im);
    if (!glow.empty) g.add(new THREE.Mesh(glow.geometry(), m.glow));
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const halo = textTexture(64, 64, (c) => { const s = c.createRadialGradient(32, 32, 0, 32, 32, 32); s.addColorStop(0, 'rgba(255,214,150,1)'); s.addColorStop(0.25, 'rgba(255,190,110,.35)'); s.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = s; c.fillRect(0, 0, 64, 64); }); this.own.push(halo);
    const pool = new Batch(1); for (const [x, z, a] of d.lamps) { pool.frame(x + Math.sin(a) * 1.7, z + Math.cos(a) * 1.7, 0); pool.face([[-9, 0.17, 9], [9, 0.17, 9], [9, 0.17, -9], [-9, 0.17, -9]], [0, 1, 0], [1, 1, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
    if (!pool.empty) { this.pools = new THREE.Mesh(pool.geometry(), new THREE.MeshBasicMaterial({ map: halo, color: '#ffdcae', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); g.add(this.pools); }
    this.lampGlow = new THREE.Points(pg, new THREE.PointsMaterial({ map: halo, size: 9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); this.lampGlow.frustumCulled = false; g.add(this.lampGlow);

    // Street name blades share one texture, one row per name
    const names = [...new Set(d.signs.flatMap((s) => [s[2], s[4]]))].slice(0, 64), rows = 64;
    if (names.length) {
      const tex = textTexture(512, rows * 32, (c) => { names.forEach((n, i) => { const y = i * 32; c.fillStyle = '#0b6b4f'; c.fillRect(0, y, 512, 32); c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(3, y + 3, 506, 26); c.fillStyle = '#fff'; c.font = '600 21px Overpass, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, 256, y + 17, 480); }); }); this.own.push(tex);
      const b = new Batch(1);
      for (const [x, z, n0, a0, n1, a1] of d.signs) [[n0, a0, 2.95], [n1, a1, 2.68]].forEach(([n, a, y]) => {
        const i = names.indexOf(n as string); if (i < 0) return; const v1 = 1 - i / rows, v0 = v1 - 1 / rows, Y0 = y as number, w = 0.62; b.frame(x, z, a as number);
        b.face([[-w, Y0, 0.012], [w, Y0, 0.012], [w, Y0 + 0.23, 0.012], [-w, Y0 + 0.23, 0.012]], [0, 0, 1], [1, 1, 1], [[0, v0], [1, v0], [1, v1], [0, v1]]);
        b.face([[-w, Y0, -0.012], [w, Y0, -0.012], [w, Y0 + 0.23, -0.012], [-w, Y0 + 0.23, -0.012]], [0, 0, -1], [1, 1, 1], [[1, v0], [0, v0], [0, v1], [1, v1]]);
      });
      g.add(new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 })));
    }
    // Yard signs for the sample listings
    const yard = new Batch(1), board = new Batch(1), tex = textTexture(256, 192, (c) => { c.fillStyle = '#d8432b'; c.fillRect(0, 0, 256, 192); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '800 62px Overpass, Arial, sans-serif'; c.fillText('FOR', 128, 72); c.fillText('SALE', 128, 132); c.font = '600 24px Overpass, Arial, sans-serif'; c.fillText('sample listing', 128, 172); }); this.own.push(tex);
    for (const l of d.listings) { const b = d.buildings[l.b]!, u = b.d![0] + 2.6, v = b.d![1] + 6.5; yard.frame(b.x, b.z, b.r); board.frame(b.x, b.z, b.r); yard.box(u - 0.05, 0, v - 0.05, u + 0.05, 1.75, v + 0.05, rgb('#ffffff')); yard.box(u - 0.05, 1.6, v - 0.04, u + 1.0, 1.7, v + 0.04, rgb('#ffffff'), ''); for (const s of [1, -1]) board.face([[u + 0.12, 0.85, v + 0.01 * s], [u + 0.94, 0.85, v + 0.01 * s], [u + 0.94, 1.5, v + 0.01 * s], [u + 0.12, 1.5, v + 0.01 * s]], [0, 0, s], [1, 1, 1], s > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[1, 0], [0, 0], [0, 1], [1, 1]]); }
    if (!yard.empty) { const y = new THREE.Mesh(yard.geometry(), m.trim); y.castShadow = true; g.add(y, new THREE.Mesh(board.geometry(), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }))); }
  }

  private rails(station: boolean) {
    const tracks = this.data.rail.map((r) => new Track(r)).sort((a, b) => b.length - a.length); if (!tracks.length) return;
    const b = new Batch(1), steel = rgb('#8d8a86'), tie = rgb('#5b5148');
    for (const t of tracks) for (let s = 0; s < t.length; s += 0.75) {
      const p = t.sample(s); b.frame(p.x, p.z, p.a); b.box(-1.25, 0.12, -0.12, 1.25, 0.24, 0.12, tie);
      for (const x of [-0.72, 0.72]) b.box(x - 0.04, 0.24, -0.39, x + 0.04, 0.38, 0.39, steel, 'yzZ');
    }
    const mesh = new THREE.Mesh(b.geometry(), this.m.trim); mesh.receiveShadow = true; this.group.add(mesh);
    if (!station || tracks[0]!.length < 300) return;
    const parts = [paint(new THREE.BoxGeometry(3, 3.9, 25), '#c4c9cc').translate(0, 2.7, 0), paint(new THREE.BoxGeometry(2.6, 0.35, 24.6), '#a9afb3').translate(0, 4.8, 0), paint(new THREE.BoxGeometry(2.4, 0.7, 20), '#25282b').translate(0, 0.65, 0), paint(new THREE.BoxGeometry(3.04, 0.3, 25.02), '#24508f').translate(0, 1.35, 0)];
    for (const y of [2.15, 3.6]) for (const x of [-1.52, 1.52]) for (let i = 0; i < 11; i++) parts.push(paint(new THREE.BoxGeometry(0.04, 0.72, 1.5), '#1a2229').translate(x, y, -10 + i * 2));
    const im = new THREE.InstancedMesh(join(parts), this.m.metal, 6); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.group.add(im); this.train = { m: im, t: tracks[0]!, d: 0 };
  }

  private cars(r: () => number, q: Quality) {
    const spots: [number, number, number][] = [];
    for (const b of this.data.buildings) if (b.k === 'h' && b.g && r() < 0.42) { const c = Math.cos(b.r), s = Math.sin(b.r), u = b.g[0] + (b.g[2] > 4 ? (r() < 0.5 ? -1.1 : 1.1) : 0), v = b.g[1] + 3.4 + r() * 1.5; spots.push([b.x + u * c + v * s, b.z - u * s + v * c, b.r + (r() < 0.7 ? Math.PI : 0)]); }
    for (const { t, cls } of this.tracks) if (cls === 'residential') for (let s = 18; s < t.length - 18; s += 13) if (r() < 0.1) { const p = t.sample(s), side = r() < 0.5 ? 1 : -1; spots.push([p.x + Math.cos(p.a) * 3.1 * side, p.z - Math.sin(p.a) * 3.1 * side, p.a + (side > 0 ? Math.PI : 0)]); }
    const color = () => new THREE.Color(pick(r, PAINT)), kind = () => { const k = r(); return k < 0.4 ? 'suv' : k < 0.75 ? 'sedan' : k < 0.88 ? 'minivan' : 'pickup'; };
    for (const [x, z, a] of spots) this.fleet.push({ kind: kind(), x, y: 0.02 + (this.nearRoad(x, z) ? 0 : 0.11), z, a, w: 1, color: color() });
    const lanes = this.tracks.filter((t) => t.t.length > 180 && ['residential', 'tertiary', 'secondary', 'primary'].includes(t.cls)), n = lanes.length ? (q.mobile ? 10 : 22) : 0;
    for (let i = 0; i < n; i++) { const l = i % 3 ? (lanes.filter((x) => x.cls !== 'residential')[i % Math.max(1, lanes.filter((x) => x.cls !== 'residential').length)] ?? pick(r, lanes)) : pick(r, lanes); this.moving.push({ t: l.t, d: r() * l.t.length, v: l.cls === 'residential' ? 8 : 13, dir: r() < 0.5 ? 1 : -1 }); }
    for (let i = 0; i < n; i++) { const p: Prop = { kind: kind(), x: 0, y: 0.02, z: 0, a: 0, w: 1, color: color() }; this.moving[i]!.p = p; this.fleet.push(p); }
    for (const suv of [false, true]) { const im = new THREE.InstancedMesh(carGeometry(suv), this.m.car, this.fleet.length || 1); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(im); this.simple.push(im); }
  }
  private nearRoad(x: number, z: number) { return this.tracks.some((t) => t.cls === 'residential' && t.t.nearest(x, z).off < 4.2); }

  sharp(on: boolean) { this.trees.sharp(on); }
  setSeason(s: Season) { this.trees.setSeason(s); }

  private spots?: [number, number][];
  private get posts(): [number, number][] { return (this.spots ??= [...this.data.lamps.map(([x, z]): [number, number] => [x, z]), ...(this.data.yard ?? []).filter((y) => YARD[y[0]] === 'utility_pole').map((y): [number, number] => [y[1], y[2]])]); }
  /** Fences, hedges, patios, hydrants and power lines from tools/yards.py. */
  private yards() {
    const wood = ['#c9c2b8', '#b3ada3', '#d8c4a6', '#a89c8e'].map((c) => new THREE.Color(c)), tones: Record<string, string[]> = { patio_set: ['#ffffff', '#c9d8c0', '#e3b9a0', '#9fb4c8'], trash_bin: ['#ffffff', '#8fb0d6', '#9cc79a'], kids_bike: ['#ffffff', '#ffb0a0', '#a9d0ff'] }, white = new THREE.Color('#fff');
    for (const [k, x, z, a, w] of this.data.yard ?? []) {
      // One tone for a whole yard, so a fence doesn't change colour from panel to panel
      const kind = YARD[k]!, lot = Math.abs(Math.floor(x / 30) * 7 + Math.floor(z / 30) * 13), t = tones[kind]; this.yard.push({ kind, x, y: 0.02, z, a, w, color: kind === 'fence_privacy' || kind === 'fence_gate' ? wood[lot % 4]! : t ? new THREE.Color(t[lot % t.length]) : white });
    }
    // Four wires between poles, with the sag real ones have
    const pts: number[] = [];
    for (const row of this.data.wires ?? []) for (let i = 1; i < row.length; i++) {
      const [ax, az, aa] = row[i - 1]!, [bx, bz, ba] = row[i]!, flip = Math.cos(aa - ba) < 0 ? -1 : 1;
      for (const o of [-1.08, -0.55, 0.55, 1.08]) for (let s = 0; s < 8; s++) for (const t of [s / 8, (s + 1) / 8]) {
        const x0 = ax + Math.cos(aa) * o, z0 = az - Math.sin(aa) * o, x1 = bx + Math.cos(ba) * o * flip, z1 = bz - Math.sin(ba) * o * flip; pts.push(x0 + (x1 - x0) * t, 10.15 - 4 * 0.75 * t * (1 - t), z0 + (z1 - z0) * t);
      }
    }
    if (pts.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const l = new THREE.LineSegments(g, this.wire); this.group.add(l); this.lines = l; }
  }

  update(dt: number, cam: THREE.Vector3, night: number) {
    if (this.lines) this.lines.visible = cam.y < 90;
    const local = cam.clone().sub(this.group.position), mat = new THREE.Matrix4(); this.trees.update(local);
    this.moving.forEach((c) => {
      c.d += c.v * dt * c.dir; if (c.d < 0 || c.d > c.t.length) c.dir = c.d < 0 ? 1 : -1;
      const p = c.t.sample(c.d), a = p.a + (c.dir < 0 ? Math.PI : 0); Object.assign(c.p!, { x: p.x - Math.cos(a) * 1.75, z: p.z + Math.sin(a) * 1.75, a });
    });
    // Detailed models close by, simple shapes further off
    const R = this.reach, P = this.props, near = (p: Prop) => Math.hypot(p.x - local.x, local.y, p.z - local.z) < R, count = [0, 0]; P.begin();
    for (const p of this.doors) if (near(p)) P.put(p);
    // Poles are tall and fences long, so they show from further away
    for (const p of this.yard) { const d = Math.hypot(p.x - local.x, local.y, p.z - local.z); if (d < (p.kind === 'utility_pole' ? R * 3 : p.kind.startsWith('fence') ? R * 1.6 : R)) P.put(p); }
    for (const p of this.fleet) if (!near(p) || !P.put(p)) { const k = p.kind === 'sedan' ? 0 : 1, im = this.simple[k]!; im.setMatrixAt(count[k]!, mat.makeRotationY(p.a).setPosition(p.x, p.y, p.z)); im.setColorAt(count[k]!, p.color); count[k]!++; }
    P.end(); this.simple.forEach((im, k) => { im.castShadow = cam.y > 40; im.count = count[k]!; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
    if (this.train) { const t = this.train, L = t.t.length + 700; t.d = (t.d + dt * 17) % L; for (let i = 0; i < 6; i++) { const s = t.d - i * 25.8, ok = s > 0 && s < t.t.length, p = t.t.sample(s); t.m.setMatrixAt(i, ok ? mat.makeRotationY(p.a).setPosition(p.x, 0.36, p.z) : mat.makeScale(0, 0, 0)); } t.m.instanceMatrix.needsUpdate = true; }
    if (this.lampGlow) { (this.lampGlow.material as THREE.PointsMaterial).opacity = night * 0.8; this.lampGlow.visible = night > 0.02; }
    if (this.pools) { (this.pools.material as THREE.MeshBasicMaterial).opacity = night * 0.3; this.pools.visible = night > 0.02; }
  }

  /** Which building does this ray hit first? Works on footprints, so it's fast enough for hover. */
  hit(ray: Ray): { i: number; t: number } | null {
    let best: { i: number; t: number } | null = null; const o = ray.o.clone().sub(this.group.position), d = ray.d;
    this.data.buildings.forEach((b, i) => {
      const c = Math.cos(b.r), s = Math.sin(b.r), ox = o.x - b.x, oz = o.z - b.z; if (Math.abs(d.y) < 1e-6 && Math.hypot(ox, oz) > 400) return;
      const lx = ox * c - oz * s, lz = ox * s + oz * c, dx = d.x * c - d.z * s, dz = d.x * s + d.z * c;
      for (const [x0, z0, x1, z1] of rectsOf(b)) {
        let t0 = 0, t1 = 1e6;
        for (const [p, v, lo, hi] of [[lx, dx, x0, x1], [o.y, d.y, 0, b.h], [lz, dz, z0, z1]] as const) {
          if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) t1 = -1; } else { const a = (lo - p) / v, e = (hi - p) / v; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e)); }
        }
        if (t0 <= t1 && (!best || t0 < best.t)) best = { i, t: t0 };
      }
    });
    return best;
  }

  /** Keep a walker out of buildings: returns a corrected position in place coordinates. */
  pushOut(x: number, z: number, pad = 0.7): [number, number] {
    for (const b of this.data.buildings) {
      if (Math.abs(b.x - x) > 60 || Math.abs(b.z - z) > 60) continue; const c = Math.cos(b.r), s = Math.sin(b.r);
      for (const [x0, z0, x1, z1] of rectsOf(b)) {
        let lx = (x - b.x) * c - (z - b.z) * s, lz = (x - b.x) * s + (z - b.z) * c; if (lx < x0 - pad || lx > x1 + pad || lz < z0 - pad || lz > z1 + pad) continue;
        const e = [lx - x0 + pad, x1 + pad - lx, lz - z0 + pad, z1 + pad - lz], k = e.indexOf(Math.min(...e));
        if (k === 0) lx = x0 - pad; else if (k === 1) lx = x1 + pad; else if (k === 2) lz = z0 - pad; else lz = z1 + pad;
        x = b.x + lx * c + lz * s; z = b.z - lx * s + lz * c;
      }
    }
    return [x, z];
  }

  /** How open the view is from one point to another: metres between the sight line and the nearest crown. */
  clearance(ax: number, az: number, bx: number, bz: number): number {
    const ox = this.group.position.x, oz = this.group.position.z, x0 = ax - ox, z0 = az - oz, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let best = 20;
    for (const [x, z, k, s] of this.data.trees) { const t = Math.min(0.92, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / l2)), g = Math.hypot(x0 + dx * t - x, z0 + dz * t - z) - [4.9, 6.2, 5.4, 2.9, 2.8, 0.8][k]! * s * (s > 1.25 ? 0.75 : 1); if (g < best) best = g; }
    // A pole in the middle of the picture is as bad as a tree
    for (const [x, z] of this.posts) { const t = (x - x0) * dx + (z - z0) * dz; if (t < 0 || t > l2) continue; const g = Math.hypot(x0 + (dx * t) / l2 - x, z0 + (dz * t) / l2 - z) - 3.4; if (g < best) best = g; }
    return best;
  }

  dispose() { this.props.dispose(); this.lines?.geometry.dispose(); this.wire.dispose(); this.group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); }); this.own.forEach((t) => t.dispose()); this.group.removeFromParent(); }
}

const boxes = new WeakMap<Building, [number, number, number, number][]>();
function rectsOf(b: Building): [number, number, number, number][] {
  if (b.w) return b.w; let v = boxes.get(b);
  if (!v) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < b.p!.length; i += 2) { x0 = Math.min(x0, b.p![i]! / 100); x1 = Math.max(x1, b.p![i]! / 100); z0 = Math.min(z0, b.p![i + 1]! / 100); z1 = Math.max(z1, b.p![i + 1]! / 100); } boxes.set(b, (v = [[x0, z0, x1, z1]])); }
  return v;
}
