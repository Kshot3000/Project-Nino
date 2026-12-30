import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelBytes } from './models';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Quality, Season } from '../types';
import { rng } from '../util';
import type { Materials } from './materials';
import type { Shrub } from './houses';

/** 0 maple, 1 oak, 2 linden, 3 spruce, 4 small ornamental, 5 shrub */
interface Kind { h: number; r: number; base: number; leaf: 'broad' | 'needle' | 'small'; near: number; far: number; card: number; summer: string[]; fall: string[] }
const KINDS: Kind[] = [
  { h: 11, r: 4.1, base: 3.0, leaf: 'broad', near: 430, far: 46, card: 1.5, summer: ['#5d8a33', '#6b963c', '#4f7c2f'], fall: ['#e0702a', '#d9452a', '#eda534'] },
  { h: 13, r: 5.2, base: 3.6, leaf: 'broad', near: 520, far: 52, card: 1.65, summer: ['#49702c', '#557b31', '#416728'], fall: ['#a85a2a', '#c0762f', '#8d4a28'] },
  { h: 13, r: 3.4, base: 3.0, leaf: 'small', near: 430, far: 46, card: 1.5, summer: ['#77a040', '#6a9438', '#82a84a'], fall: ['#f0c23a', '#e8b02e', '#d99a2b'] },
  { h: 11, r: 2.6, base: 0.5, leaf: 'needle', near: 300, far: 60, card: 1.7, summer: ['#35593c', '#2e5038', '#456a50'], fall: ['#35593c', '#2e5038', '#456a50'] },
  { h: 5, r: 2.1, base: 1.4, leaf: 'small', near: 210, far: 30, card: 0.95, summer: ['#7d9f45', '#8f5a63', '#688f3d'], fall: ['#cf5030', '#a33535', '#e39a3a'] },
  { h: 1.25, r: 0.75, base: 0.0, leaf: 'small', near: 64, far: 12, card: 0.55, summer: ['#4a7434', '#5b843c', '#3d6430'], fall: ['#54733a', '#8a6a34', '#4a6a34'] },
];

function crown(k: Kind, count: number, scale: number, seed: number): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), cy = (k.base + k.h) / 2, ry = (k.h - k.base) / 2;
  // Leaves gather in boughs around the crown, which leaves gaps and an uneven outline like a real tree.
  const small = k.h < 2, boughs = Array.from({ length: small ? 5 : 15 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / (small ? 5 : 15), th = i * 2.4 + r() * 0.7, w = Math.sqrt(1 - y * y), d = 0.5 + r() * 0.24;
    return { c: new THREE.Vector3(Math.cos(th) * w * d * k.r, cy + y * ry * (y < 0 ? 0.55 : 0.68), Math.sin(th) * w * d * k.r), s: k.r * (0.36 + r() * 0.2) };
  });
  for (let i = 0; i < count; i++) {
    let size = k.card * scale * (0.75 + r() * 0.5), shade: number;
    if (k.leaf === 'needle') {
      const t = Math.pow(r(), 0.75), y = k.base + (1 - t) * (k.h - k.base) , rad = k.r * t * (0.55 + r() * 0.45), th = r() * 6.283;
      v.set(Math.cos(th) * rad, y, Math.sin(th) * rad); n.set(Math.cos(th), 0.55, Math.sin(th)).normalize();
      a.set(-Math.sin(th), 0, Math.cos(th)); b.set(Math.cos(th) * 0.75, -0.62, Math.sin(th) * 0.75).multiplyScalar(-1); size *= 0.5 + t * 0.6; shade = 0.45 + 0.55 * (rad / (k.r * t + 0.01));
    } else {
      v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (v.lengthSq() > 1 || v.lengthSq() < 0.02) { i--; continue; }
      const g = boughs[i % boughs.length]!, d = Math.pow(v.length(), 0.5); v.normalize(); n.copy(v);
      v.set(g.c.x + v.x * g.s * d * 1.15, g.c.y + v.y * g.s * d * 0.8, g.c.z + v.z * g.s * d * 1.15);
      const out = Math.min(1, Math.hypot(v.x / k.r, (v.y - cy) / ry, v.z / k.r)); n.multiplyScalar(0.8).add(a.set(v.x / k.r, (v.y - cy) / ry + 0.35, v.z / k.r)).normalize();
      a.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); b.copy(n).cross(a).normalize(); a.copy(b).cross(n).lerp(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5), 0.5).normalize();
      shade = (0.34 + 0.66 * Math.pow(out, 1.6)) * (0.62 + 0.38 * d * d) * (0.78 + 0.22 * (v.y / k.h));
    }
    const at = pos.length / 3, tone = shade * (0.9 + r() * 0.2);
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(v.x + (a.x * s + b.x * t) * size, Math.max(0.05, v.y + (a.y * s + b.y * t) * size), v.z + (a.z * s + b.z * t) * size);
      nor.push(n.x, n.y, n.z); uv.push((s + 1) / 2, (t + 1) / 2); col.push(tone, tone, tone);
    }
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return geo(pos, nor, uv, col, idx);
}

function geo(pos: number[], nor: number[], uv: number[], col: number[], idx: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

function wood(k: Kind, depth: number, seed: number): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const limb = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, lv: number) => {
    const q = p.clone().addScaledVector(d, len), sides = lv === 0 ? 7 : lv === 1 ? 4 : 3, x = new THREE.Vector3(d.y, -d.x, 0.01).normalize(), z = d.clone().cross(x), at = pos.length / 3, tip = rad * (lv === 0 ? 0.6 : 0.4);
    for (let e = 0; e < 2; e++) for (let i = 0; i < sides; i++) {
      const t = (i / sides) * 6.283, nx = x.x * Math.cos(t) + z.x * Math.sin(t), ny = x.y * Math.cos(t) + z.y * Math.sin(t), nz = x.z * Math.cos(t) + z.z * Math.sin(t), c = e ? q : p, w = e ? tip : lv === 0 ? rad * 1.25 : rad;
      pos.push(c.x + nx * w, c.y + ny * w, c.z + nz * w); nor.push(nx, ny, nz); uv.push(i / sides, e); const s = 0.24 + r() * 0.08; col.push(s * 1.15, s, s * 0.82);
    }
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; idx.push(at + i, at + sides + i, at + j, at + j, at + sides + i, at + sides + j); }
    if (lv >= depth) return;
    const n = lv === 0 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const t = lv === 0 ? 0.42 + (0.58 * i) / (n - 1) : 0.35 + r() * 0.65, th = i * 2.4 + r(), up = lv === 0 ? 0.55 + t * 0.7 : 0.5, nd = new THREE.Vector3(Math.cos(th), up, Math.sin(th)).normalize();
      if (lv) nd.lerp(d, 0.45).normalize();
      limb(p.clone().addScaledVector(d, len * t), nd, lv === 0 ? k.r * (1.25 - t * 0.35) : len * 0.55, rad * (lv === 0 ? 0.42 : 0.5), lv + 1);
    }
  };
  if (k.h > 2) limb(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.02, 1, 0.02).normalize(), k.leaf === 'needle' ? k.h * 0.92 : k.h * 0.68, k.h * 0.021, 0);
  return geo(pos, nor, uv, col, idx);
}

interface Item { x: number; z: number; m: THREE.Matrix4; tint: number; flower: number }
const FLOWER = ['#d9d3e8', '#c7566b', '#e8c34e'];

/** One level of detail of one kind of tree. */
interface Part { leaf: THREE.BufferGeometry; leafMat: THREE.Material; wood?: THREE.BufferGeometry; woodMat?: THREE.Material; scale: number }
export type TreeModels = { near: Part; far: Part }[];
const FILES: [file: string, scale: number][] = [['maple', 0.84], ['oak', 0.84], ['honey_locust', 0.9], ['spruce', 1], ['ornamental', 0.9], ['shrub', 0.95]];

/** The modelled trees. If any of them can't load, the site keeps using the generated ones. */
export async function loadTrees(mats: Materials): Promise<TreeModels | null> {
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    // Plain image loading, since some hosts block fetching the blob addresses the default loader uses.
    loader.register((p) => { (p as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(); return { name: 'plain-images' }; });
    return await Promise.all(FILES.map(async ([file, scale]) => {
      const { scene } = await loader.parseAsync(await modelBytes(`trees/${file}`), ''); scene.updateMatrixWorld(true);
      const leafMats = new Map<THREE.Texture, THREE.Material>(), part = (which: string): Part => {
        const out: Partial<Part> = { scale };
        scene.getObjectByName(`${file}_${which}`)!.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return; const src = o.material as THREE.MeshStandardMaterial, g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld); if (!src.map) throw new Error(`${file}: no texture`);
          let m = leafMats.get(src.map); if (!m) leafMats.set(src.map, (m = src.name === 'leaf' ? mats.leafFrom(src.map) : mats.barkFrom(src.map, src.normalMap)));
          if (src.name === 'leaf') { out.leaf = g; out.leafMat = m; } else { out.wood = g; out.woodMat = m; }
        });
        return out as Part;
      };
      return { near: part('near'), far: part('far') };
    }));
  } catch (e) { console.warn('Using generated trees', e); return null; }
}

/** All trees and shrubs of one neighborhood, in three levels of detail that follow the camera. */
export class Trees {
  readonly group = new THREE.Group();
  private items: Item[][] = KINDS.map(() => []);
  private tiers: { leaf: THREE.InstancedMesh; wood?: THREE.InstancedMesh; scale: number }[][] = [];
  private last = new THREE.Vector3(1e9, 0, 0); private season: Season = 'summer';

  constructor(trees: [number, number, number, number][], shrubs: Shrub[], mats: Materials, private q: Quality, models: TreeModels | null) {
    const r = rng(42), e = new THREE.Euler(), quat = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const add = (x: number, z: number, k: number, size: number, flower: number) => {
      quat.setFromEuler(e.set((r() - 0.5) * 0.05, r() * 6.283, (r() - 0.5) * 0.05)); s.set(size * (0.9 + r() * 0.2), size, size * (0.9 + r() * 0.2));
      this.items[k]!.push({ x, z, m: new THREE.Matrix4().compose(p.set(x, 0.05, z), quat, s), tint: Math.floor(r() * 3), flower });
    };
    trees.forEach(([x, z, k, size], i) => { if (!q.mobile || i % 4) add(x, z, k, size, 0); });
    shrubs.forEach(([x, z, size, f], i) => { if (!q.mobile || i % 2) add(x, z, 5, size, f); });
    KINDS.forEach((k, i) => {
      const n = this.items[i]!.length || 1, needle = k.leaf === 'needle', own = (count: number, scale: number, depth: number): Part => ({ leaf: crown(k, count, scale, i + 3), leafMat: mats.leaf[k.leaf], wood: i < 5 ? wood(k, needle ? 0 : depth, i + 9) : undefined, woodMat: mats.bark, scale: 1 });
      const lite = q.mobile ? 0.5 : 1, md = models?.[i], parts = [md?.near ?? own(Math.round(k.near * lite), q.mobile ? 1.25 : 1, 2), md?.far ?? own(k.far, i === 5 ? 1.5 : 1.9, 1), own(k.far, i === 5 ? 1.5 : 1.9, 1)];
      const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); return im; };
      this.tiers.push(parts.map((t) => { const leaf = mk(t.leaf, t.leafMat); leaf.setColorAt(0, new THREE.Color()); return { leaf, wood: t.wood ? mk(t.wood, t.woodMat!) : undefined, scale: t.scale }; }));
    });
  }

  setSeason(s: Season) { this.season = s; this.last.x = 1e9; }

  update(cam: THREE.Vector3) {
    if (Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 8 && Math.abs(cam.y - this.last.y) < 15) return;
    this.last.copy(cam); const c = new THREE.Color(), m = new THREE.Matrix4(), v = new THREE.Vector3(), R = this.q.treeNear;
    KINDS.forEach((k, i) => {
      const tiers = this.tiers[i]!, bare = this.season === 'winter' && k.leaf !== 'needle' && i !== 5, n = [0, 0, 0], tints = this.season === 'summer' ? k.summer : k.fall, near = i === 5 ? R * 0.45 : R;
      if (!(i === 5 && cam.y > 220)) for (const t of this.items[i]!) {
        const d = Math.hypot(t.x - cam.x, t.z - cam.z, cam.y), l = d < near ? 0 : d < near * 3.4 ? 1 : 2, tier = tiers[l]!, at = n[l]!++;
        c.set(t.flower && this.season === 'summer' ? FLOWER[t.flower - 1]! : tints[t.tint]!).multiplyScalar(i === 3 ? 1.5 : 1.75);
        m.copy(t.m); if (tier.scale !== 1) m.scale(v.setScalar(tier.scale)); tier.leaf.setMatrixAt(at, m); tier.leaf.setColorAt(at, c); tier.wood?.setMatrixAt(at, m);
      }
      tiers.forEach((t, l) => { t.leaf.count = n[l]!; t.leaf.visible = !bare && n[l]! > 0; t.leaf.instanceMatrix.needsUpdate = true; if (t.leaf.instanceColor) t.leaf.instanceColor.needsUpdate = true; if (t.wood) { t.wood.count = n[l]!; t.wood.visible = n[l]! > 0; t.wood.instanceMatrix.needsUpdate = true; } });
    });
  }
}

/** Rough trees for the land around the loaded neighborhood and for the view of the towns from above. */
export function farTreeGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.getAttribute('position'), r = rng(5), n = p.count, col = new Float32Array(n * 3), seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); let k = seen.get(key); if (!k) seen.set(key, (k = 0.8 + r() * 0.4));
    const y = p.getY(i); p.setXYZ(i, p.getX(i) * k, y * k * 0.95 + 1.1, p.getZ(i) * k); col.fill(0.55 + 0.45 * (y * 0.5 + 0.5), i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; // keeps the sphere's own smooth normals
}
