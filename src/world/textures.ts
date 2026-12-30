import * as THREE from 'three';
import { rng } from '../util';

/** Every surface is generated here, so the site ships no image files. */
export interface Surface { map: THREE.Texture; normalMap: THREE.Texture }

const table = (() => { const r = rng(7); return Float32Array.from({ length: 65536 }, () => r()); })();
const at = (x: number, y: number, f: number) => table[((((y % f) + f) % f) * 251 + (((x % f) + f) % f) * 17 + f * 131) & 65535]!;
/** Value noise that repeats every `f` cells, so the tile has no seam. */
function noise(u: number, v: number, f: number) {
  const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y);
  let a = x - xi, b = y - yi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const p = at(xi, yi, f), q = at(xi + 1, yi, f), r = at(xi, yi + 1, f), s = at(xi + 1, yi + 1, f);
  return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}
const fbm = (u: number, v: number, f: number, n = 4) => {
  let s = 0, a = 0.5, t = 0;
  for (let i = 0; i < n; i++) { s += a * noise(u, v, f << i); t += a; a *= 0.5; }
  return s / t;
};

type Out = [height: number, r: number, g: number, b: number];
function surface(size: number, strength: number, fn: (u: number, v: number) => Out): Surface {
  const H = new Float32Array(size * size), col = new Uint8ClampedArray(size * size * 4), nor = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, [h, r, g, b] = fn(x / size, y / size);
    H[i] = h; col[i * 4] = r * 255; col[i * 4 + 1] = g * 255; col[i * 4 + 2] = b * 255; col[i * 4 + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, w = size - 1;
    const dx = (H[y * size + ((x + 1) & w)]! - H[y * size + ((x - 1) & w)]!) * strength;
    const dy = (H[((y + 1) & w) * size + x]! - H[((y - 1) & w) * size + x]!) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    nor[i * 4] = (-dx * l * 0.5 + 0.5) * 255; nor[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; nor[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nor[i * 4 + 3] = 255;
  }
  const make = (d: Uint8ClampedArray, srgb: boolean) => {
    const t = new THREE.DataTexture(new Uint8Array(d.buffer as ArrayBuffer), size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  };
  return { map: make(col, true), normalMap: make(nor, false) };
}

const grey = (h: number, v: number): Out => [h, v, v, v];

export function makeSurfaces() {
  return {
    siding: surface(256, 3, (u, v) => {
      const lap = (v * 8) % 1, n = noise(u, v, 64) * 0.03;
      return grey((1 - lap) * 0.9 + n, 0.95 - (lap > 0.9 ? 0.34 : 0) + n - fbm(u, v, 3) * 0.05);
    }),
    brick: surface(512, 2.2, (u, v) => {
      const row = Math.floor(v * 16), x = u * 6 + (row & 1) * 0.5, bx = Math.floor(x), fx = x - bx, fy = (v * 16) % 1;
      const m = fx < 0.045 || fx > 0.955 || fy < 0.12 || fy > 0.88, id = at(bx, row, 48), n = noise(u, v, 128);
      return m ? grey(0.1, 0.86 + n * 0.1) : [0.7 + n * 0.3 + id * 0.2, 0.56 + id * 0.26 + n * 0.1, 0.54 + id * 0.24 + n * 0.1, 0.52 + id * 0.22 + n * 0.1];
    }),
    shingle: surface(512, 2.6, (u, v) => {
      const row = Math.floor(v * 14), x = u * 10 + at(row, 3, 64), bx = Math.floor(x), fx = x - bx, fy = (v * 14) % 1, id = at(((bx % 10) + 10) % 10, row, 61);
      const gap = fx < 0.04 || fy < 0.1, n = noise(u, v, 200);
      return grey(gap ? 0 : 0.5 + fy * -0.3 + id * 0.35 + n * 0.25, (gap ? 0.42 : 0.7 + id * 0.24) + n * 0.12 - 0.06);
    }),
    asphalt: surface(512, 1.1, (u, v) => {
      const s = noise(u, v, 220), p = fbm(u, v, 4), crack = Math.abs(fbm(u, v, 5, 3) - 0.5) < 0.006 ? 0.16 : 0, b = 0.4 + s * 0.13 + p * 0.12 - crack;
      return [s - crack * 5, b, b, b * 1.02];
    }),
    concrete: surface(512, 1.2, (u, v) => {
      const j = Math.min((u * 2) % 1, 1 - ((u * 2) % 1), (v * 2) % 1, 1 - ((v * 2) % 1)) < 0.012, s = noise(u, v, 180), b = 0.74 + s * 0.07 + fbm(u, v, 5) * 0.14 - (j ? 0.26 : 0);
      return [j ? 0 : 0.6 + s * 0.2, b, b * 0.98, b * 0.94];
    }),
    grass: surface(512, 2.4, (u, v) => {
      const a = noise(u, v * 0.5 + noise(u, v, 9) * 0.06, 200), b = noise(u, v, 128), p = fbm(u, v, 5), k = 0.55 + a * 0.3 + b * 0.16;
      return [a * 0.6 + b * 0.4, (0.35 + p * 0.12) * k, (0.5 + p * 0.05) * k, 0.2 * k];
    }),
    gravel: surface(256, 3, (u, v) => { const n = noise(u, v, 60), m = noise(u, v, 100), b = 0.35 + n * 0.25 + m * 0.2; return [n + m, b, b * 0.96, b * 0.9]; }),
    wood: surface(512, 1.4, (u, v) => {
      const p = Math.floor(u * 8), x = v + at(p, 5, 64), seg = Math.floor(x * 2), id = at(p, seg, 57), edge = (u * 8) % 1 < 0.02 || (x * 2) % 1 < 0.004;
      const g = noise(u * 1, v * 0.12, 160) * 0.6 + noise(u, v * 0.25, 60) * 0.4, k = edge ? 0.4 : 0.74 + id * 0.2 + g * 0.16;
      return [edge ? 0 : 0.7 + g * 0.2, k, k * 0.93, k * 0.85];
    }),
    fabric: surface(256, 1.8, (u, v) => { const w = Math.sin(u * 402) * 0.5 + Math.sin(v * 402) * 0.5, n = noise(u, v, 90); return grey(w * 0.4 + n * 0.5, 0.86 + w * 0.05 + n * 0.09); }),
    plain: surface(128, 0.5, (u, v) => grey(noise(u, v, 60), 0.96 + noise(u, v, 40) * 0.04)),
  };
}
export type Surfaces = ReturnType<typeof makeSurfaces>;

/** A spray of leaves (or needles) with a transparent background. */
export function leafTexture(kind: 'broad' | 'needle' | 'small'): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, r = rng(kind.length * 31);
  g.clearRect(0, 0, 256, 256);
  if (kind === 'needle') {
    for (let i = 0; i < 1500; i++) {
      const y = r() * 250, half = 24 + (y / 256) * 90, side = r() < 0.5 ? -1 : 1, x0 = 128 + side * r() * half, l = 14 + r() * 18, v = 110 + r() * 130;
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + side * l * 0.6, y + l * 0.8); g.stroke();
    }
  } else {
    const n = kind === 'broad' ? 95 : 190, s = kind === 'broad' ? 19 : 12;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 108, v = 130 + (i / n) * 90 + r() * 35;
      g.save(); g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); g.rotate(r() * 6.3);
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * 0.2, -s * 0.75, s, 0); g.quadraticCurveTo(-s * 0.2, s * 0.75, -s, 0); g.fill();
      g.strokeStyle = `rgba(60,60,60,.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore();
    }
  }
  // Fill the clear pixels with grey, so mipmaps don't pull a dark fringe into the edges.
  const d = g.getImageData(0, 0, 256, 256);
  const out = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4, o = ((255 - y) * 256 + x) * 4, a = d.data[i + 3]!;
    for (let k = 0; k < 3; k++) out[o + k] = a > 20 ? d.data[i + k]! : 170;
    out[o + 3] = a;
  }
  const t = new THREE.DataTexture(out, 256, 256, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function textTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
