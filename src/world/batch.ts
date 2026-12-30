import * as THREE from 'three';

type V3 = readonly [number, number, number];

/** Collects many small quads into one mesh. Positions are given in the local frame of a building. */
export class Batch {
  private pos = new Float32Array(4096 * 3); private nor = new Float32Array(4096 * 3);
  private uv = new Float32Array(4096 * 2); private col = new Float32Array(4096 * 3);
  private idx: number[] = []; private n = 0;
  private cx = 0; private cz = 0; private c = 1; private s = 0;

  constructor(readonly tile = 1, private readonly extra: 'color' | 'aWin' = 'color') {}

  frame(x: number, z: number, r: number) { this.cx = x; this.cz = z; this.c = Math.cos(r); this.s = Math.sin(r); }
  get empty() { return this.n === 0; }

  private grow() {
    const big = (a: Float32Array<ArrayBuffer>) => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
    this.pos = big(this.pos); this.nor = big(this.nor); this.uv = big(this.uv); this.col = big(this.col);
  }
  private vert(p: V3, nx: number, ny: number, nz: number, u: number, v: number, col: V3) {
    if ((this.n + 1) * 3 > this.pos.length) this.grow();
    const i = this.n * 3, { c, s } = this;
    this.pos[i] = this.cx + p[0] * c + p[2] * s; this.pos[i + 1] = p[1]; this.pos[i + 2] = this.cz - p[0] * s + p[2] * c;
    this.nor[i] = nx * c + nz * s; this.nor[i + 1] = ny; this.nor[i + 2] = -nx * s + nz * c;
    this.uv[this.n * 2] = u; this.uv[this.n * 2 + 1] = v;
    this.col[i] = col[0]; this.col[i + 1] = col[1]; this.col[i + 2] = col[2];
    return this.n++;
  }

  /** A flat polygon of 3 or 4 points. `toward` says which way it faces, so callers needn't track winding. */
  face(pts: V3[], toward: V3, col: V3, uvs?: readonly (readonly [number, number])[]) {
    const [a, b, c] = pts as [V3, V3, V3];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const flip = nx * toward[0] + ny * toward[1] + nz * toward[2] < 0;
    if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const at = this.n;
    pts.forEach((p, i) => {
      let u: number, v: number;
      if (uvs) [u, v] = uvs[i]!;
      else if (Math.abs(ny) > 0.95) { u = p[0]; v = p[2]; }
      else if (Math.abs(nx) > Math.abs(nz)) { u = p[2]; v = p[1] / Math.sqrt(1 - ny * ny); }
      else { u = p[0]; v = p[1] / Math.sqrt(1 - ny * ny); }
      this.vert(p, nx, ny, nz, u / this.tile, v / this.tile, col);
    });
    const tri = (i: number, j: number, k: number) => (flip ? this.idx.push(at + i, at + k, at + j) : this.idx.push(at + i, at + j, at + k));
    tri(0, 1, 2); if (pts.length === 4) tri(0, 2, 3);
  }

  /** Axis-aligned box. `skip` leaves out faces nobody can see: x X y Y z Z (lower case is the minimum side). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: V3, skip = 'y') {
    if (!skip.includes('X')) this.face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], col);
    if (!skip.includes('x')) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], col);
    if (!skip.includes('Z')) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], col);
    if (!skip.includes('z')) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], col);
    if (!skip.includes('Y')) this.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], col);
    if (!skip.includes('y')) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], col);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute(this.extra, new THREE.BufferAttribute(this.col.slice(0, n * 3), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    return g;
  }
}

const cache = new Map<string, V3>();
/** Hex colour to linear RGB, which is what vertex colours need. */
export function rgb(hex: string): V3 {
  let v = cache.get(hex);
  if (!v) { const c = new THREE.Color(hex); v = [c.r, c.g, c.b]; cache.set(hex, v); }
  return v;
}
export type { V3 };
