import * as THREE from 'three';
import type { Flat, PlaceData, Poly, Quality, RegionData, Season } from '../types';
import { rng } from '../util';
import type { Materials } from './materials';
import { farTreeGeometry } from './trees';

const WIDTH: Record<string, number> = { motorway: 13, primary: 9, secondary: 8, tertiary: 6.5, residential: 4.4, rail: 3 };

/** The four towns seen from above. Every building is real; each is drawn as one small block. */
export class Region {
  readonly group = new THREE.Group();
  private homes: THREE.InstancedMesh; private big: THREE.InstancedMesh; private trees: THREE.InstancedMesh;
  private b: { x: number; z: number; w: number; l: number; a: number; h: number }[] = [];

  constructor(readonly data: RegionData, m: Materials, private q: Quality) {
    // Flat layers draw in order with no depth test, so they never flicker from far away.
    const layer = (g: THREE.BufferGeometry, color: string, order: number) => {
      const mat = m.paint.clone(); mat.onBeforeCompile = m.walk.onBeforeCompile; mat.customProgramCacheKey = () => 'region'; mat.vertexColors = false; mat.color.set(color); mat.roughness = 1; mat.depthTest = false; mat.depthWrite = false; mat.polygonOffset = false;
      const x = new THREE.Mesh(g, mat); x.renderOrder = order; x.receiveShadow = true; x.frustumCulled = false; x.position.y = -0.3; this.group.add(x); return x;
    };
    layer(new THREE.CircleGeometry(24000, 48).rotateX(-Math.PI / 2), '#8d9c6a', -60);
    data.towns.forEach((t, i) => layer(shapes(t.shape), ['#7b9850', '#86a05a', '#7f9b55', '#89a15c'][i]!, -59));
    layer(shapes(data.green), '#5f8a3c', -58); layer(shapes(data.water), '#3f7488', -57);
    const colors: Record<string, string> = { residential: '#9b9c98', tertiary: '#8d8e8c', secondary: '#838583', primary: '#7b7d7c', motorway: '#76797a', rail: '#6c625a' };
    ['residential', 'tertiary', 'secondary', 'primary', 'motorway', 'rail'].forEach((c, i) => { if (data.lines[c]) layer(ribbons(data.lines[c]!, WIDTH[c]!), colors[c]!, -56 + i); });
    layer(outline(data.towns.map((t) => t.shape), 16), '#f7f3e6', -49);

    const raw = atob(data.buildings), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const u = new Uint16Array(bytes.buffer), k = data.span / 65535;
    for (let i = 0; i < data.count; i++) { const o = i * 6; this.b.push({ x: data.origin[0] + u[o]! * k, z: data.origin[1] + u[o + 1]! * k, w: u[o + 2]! / 10, l: u[o + 3]! / 10, a: (u[o + 4]! / 65535) * Math.PI, h: Math.floor(u[o + 5]! / 10) / 100 }); }

    this.homes = new THREE.InstancedMesh(gable(), m.model, data.count); this.big = new THREE.InstancedMesh(block(), m.model, data.count);
    const tm = m.model.clone(); tm.onBeforeCompile = m.model.onBeforeCompile; tm.customProgramCacheKey = m.model.customProgramCacheKey;
    this.trees = new THREE.InstancedMesh(farTreeGeometry(), tm, q.mobile ? 16000 : 60000);
    for (const x of [this.homes, this.big, this.trees]) { x.frustumCulled = false; x.castShadow = x.receiveShadow = true; this.group.add(x); }
    this.trees.castShadow = !q.mobile;
    this.clear(null, 'summer');
  }

  /** Leave out the blocks where a detailed neighborhood is loaded, and thicken the trees around it. */
  clear(p: PlaceData | null, season: Season) {
    const r = rng(11), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const inPlace = (x: number, z: number, pad = 0) => p && Math.abs(x - p.x) < p.half + pad && Math.abs(z - p.z) < p.half + pad;
    const roofs = ['#d9d2c6', '#cfc3b2', '#c2beb8', '#e2dbcf', '#cbb7a5']; let a = 0, b = 0, t = 0; const max = this.trees.instanceMatrix.count, every = this.b.length / max;
    const leaf = season === 'summer' ? ['#5b8535', '#4d7630', '#6b9340', '#41682f'] : season === 'fall' ? ['#c8702c', '#d9a036', '#a4502b', '#7a8a3a'] : ['#7d7468', '#867c70', '#4a6350', '#736a60'];
    this.b.forEach((h, i) => {
      const plan = r(), rx = r(), rz = r(), rs = r(), rc = r();
      if (!inPlace(h.x, h.z)) {
        q.setFromAxisAngle(up, -h.a); const small = h.w * h.l < 520;
        // Boxes run along local x; ridge follows the longer side.
        if (h.w >= h.l) s.set(h.w, h.h, h.l); else { q.setFromAxisAngle(up, -h.a - Math.PI / 2); s.set(h.l, h.h, h.w); }
        m.compose(pos.set(h.x, -0.3, h.z), q, s); c.set(roofs[Math.floor(rc * 5)]!);
        if (small) { this.homes.setMatrixAt(a, m); this.homes.setColorAt(a++, c); } else { this.big.setMatrixAt(b, m); this.big.setColorAt(b++, c); }
      }
      const near = p ? Math.hypot(h.x - p.x, h.z - p.z) < 1900 : false, n = p ? (near ? (this.q.mobile ? 1 : 3) : plan < 0.3 / every ? 1 : 0) : plan < 1 / every ? 1 : 0;
      for (let j = 0; j < n && t < max; j++) {
        const an = rx * 6.283 + j * 2.1, d = 9 + rz * 9 + Math.max(h.w, h.l) / 2, x = h.x + Math.cos(an) * d, z = h.z + Math.sin(an) * d; if (inPlace(x, z, 4)) continue;
        const k = 3 + ((rs + j * 0.37) % 1) * 2.6; m.compose(pos.set(x, 0.5, z), q.setFromAxisAngle(up, rx * 9), s.set(k, k * 1.25, k)); this.trees.setMatrixAt(t, m); this.trees.setColorAt(t++, c.set(leaf[(i + j) % 4]!));
      }
    });
    this.homes.count = a; this.big.count = b; this.trees.count = t;
    for (const x of [this.homes, this.big, this.trees]) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
  }
}

function shapes(polys: Poly[]): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const p of polys) {
    const rings = p.map((r) => { const o: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i]!, r[i + 1]!)); return o; }), at = pos.length / 3;
    for (const r of rings) for (const v of r) pos.push(v.x, 0, v.y);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(rings[0]!, rings.slice(1)) as [number, number, number][]) {
      const A = at + a, B = at + b, C = at + c, k = (pos[B * 3]! - pos[A * 3]!) * (pos[C * 3 + 2]! - pos[A * 3 + 2]!) - (pos[B * 3 + 2]! - pos[A * 3 + 2]!) * (pos[C * 3]! - pos[A * 3]!); idx.push(A, ...(k > 0 ? [C, B] : [B, C]));
    }
  }
  return ground(pos, idx);
}
function ribbons(lines: Flat[], w: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], h = w / 2;
  for (const l of lines) for (let i = 2; i < l.length; i += 2) {
    let ax = l[i - 2]!, az = l[i - 1]!, bx = l[i]!, bz = l[i + 1]!; const d = Math.hypot(bx - ax, bz - az) || 1, ux = ((bx - ax) / d) * h, uz = ((bz - az) / d) * h;
    ax -= ux * 0.6; az -= uz * 0.6; bx += ux * 0.6; bz += uz * 0.6; const n = pos.length / 3;
    pos.push(ax - uz, 0, az + ux, ax + uz, 0, az - ux, bx + uz, 0, bz - ux, bx - uz, 0, bz + ux); idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  return ground(pos, idx);
}
const outline = (towns: Poly[][], w: number) => ribbons(towns.flatMap((t) => t.map((p) => [...p[0]!, p[0]![0]!, p[0]![1]!])), w);
function ground(pos: number[], idx: number[]) {
  const g = new THREE.BufferGeometry(), n = new Float32Array(pos.length), uv = new Float32Array((pos.length / 3) * 2); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function model(tris: number[][], cols: number[]) {
  const g = new THREE.BufferGeometry(), pos: number[] = [], col: number[] = [];
  tris.forEach((t, i) => { pos.push(...t); const c = cols[i]!; for (let k = 0; k < t.length / 3; k++) col.push(c, c * 0.96, c * 0.92); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const quad = (a: number[], b: number[], c: number[], d: number[]) => [...a, ...b, ...c, ...a, ...c, ...d];
function gable() {
  const e = 0.58, o = 0.53, W = 1, R = 0.42;
  return model([
    quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, e, 0.5], [-0.5, e, 0.5]), quad([0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, e, -0.5], [0.5, e, -0.5]),
    quad([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, e, -0.5], [0.5, e, 0.5]), quad([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, e, 0.5], [-0.5, e, -0.5]),
    [0.5, e, 0.5, 0.5, e, -0.5, 0.5, 1, 0], [-0.5, e, -0.5, -0.5, e, 0.5, -0.5, 1, 0],
    quad([-o, e - 0.03, o], [o, e - 0.03, o], [o, 1, 0], [-o, 1, 0]), quad([o, e - 0.03, -o], [-o, e - 0.03, -o], [-o, 1, 0], [o, 1, 0]),
  ], [W, W, W, W, W, W, R, R]);
}
function block() {
  return model([
    quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]), quad([0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5]),
    quad([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5]), quad([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5]),
    quad([-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]),
  ], [0.85, 0.85, 0.85, 0.85, 0.72]);
}
