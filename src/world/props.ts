import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Materials } from './materials';
import { modelBytes } from './models';

/** One thing to draw as a detailed model when the camera is close: a car, a front door or a garage door. */
export interface Prop { kind: string; x: number; y: number; z: number; a: number; w: number; color: THREE.Color }
export type Models = Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; tinted: boolean }[]>;

const CARS = ['sedan', 'suv', 'minivan', 'pickup'], PARTS = ['door_simple', 'door_glazed', 'door_sidelight', 'door_grand', 'garage_single', 'garage_double'];
/** Yard and street pieces, in the order tools/yards.py numbers them. */
export const YARD = ['fence_privacy', 'fence_picket', 'hedge', 'fence_gate', 'patio_set', 'basketball_hoop', 'trash_bin', 'kids_bike', 'hydrant', 'utility_pole', 'fence_post'];
/** Materials that take the colour of each car, door or fence. */
const TINTED = new Set(['paint', 'door', 'garage', 'wood']);

export const newLoader = () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Plain image loading, since some hosts block fetching the blob addresses the default loader uses.
  loader.register((p) => { (p as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = new THREE.TextureLoader(); return { name: 'plain-images' }; });
  return loader;
};
/** Packed attributes can't hold values outside their range, so unpack before moving anything. */
export function unpacked(o: THREE.Mesh): THREE.BufferGeometry {
  const g = (o.geometry as THREE.BufferGeometry).clone();
  for (const n of ['position', 'normal']) { const a = g.getAttribute(n), f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); g.setAttribute(n, new THREE.BufferAttribute(f, 3)); }
  return g.applyMatrix4(o.matrixWorld);
}

/** A model that doesn't load is left out, and the simple shape stays. */
export async function loadProps(mats: Materials): Promise<Models> {
  const loader = newLoader(), out: Models = new Map();
  await Promise.all([...CARS.map((f) => ['cars', f] as const), ...PARTS.map((f) => ['parts', f] as const), ...YARD.map((f) => ['street', f] as const)].map(async ([dir, file]) => {
    try {
      const { scene } = await loader.parseAsync(await modelBytes(`${dir}/${file}`), ''); scene.updateMatrixWorld(true); const list: { geo: THREE.BufferGeometry; mat: THREE.Material; tinted: boolean }[] = [];
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return; const m = (o.material as THREE.MeshStandardMaterial).clone(), tinted = TINTED.has(m.name); if (tinted && dir !== 'street') m.color.set('#fff');
        if (dir === 'parts' && m.name === 'glass') { m.transparent = false; m.opacity = 1; m.color.set('#1a2328'); m.roughness = 0.08; } if (m.name === 'paint' && dir === 'cars') { m.roughness = 0.26; m.metalness = 0.3; m.envMapIntensity = 1.3; }
        list.push({ geo: unpacked(o), mat: m.name === 'leaf' && m.map ? mats.leafFrom(m.map) : mats.dress(m), tinted });
      });
      out.set(file, list);
    } catch (e) { console.warn(`Using a simple shape for ${file}`, e); }
  }));
  return out;
}

/** Draws the nearby props of a neighborhood, refilled as the camera moves. */
export class Props {
  readonly group = new THREE.Group(); private sets = new Map<string, { im: THREE.InstancedMesh[]; n: number }>(); private m = new THREE.Matrix4(); private s = new THREE.Vector3();
  constructor(models: Models, kinds: string[], private cap: number) {
    for (const k of kinds) { const parts = models.get(k); if (!parts) continue; this.sets.set(k, { n: 0, im: parts.map((p) => { const im = new THREE.InstancedMesh(p.geo, p.mat, this.room(k)); im.count = 0; im.frustumCulled = false; im.castShadow = !(p.mat as THREE.MeshStandardMaterial).transparent; im.receiveShadow = true; if (p.tinted) im.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(im); return im; }) }); }
  }
  /** Fences come in long runs, so they need more places than cars and doors. */
  private room(kind: string) { return kind.startsWith('fence') || kind === 'hedge' ? this.cap * 8 : this.cap; }
  has(kind: string) { return this.sets.has(kind); }
  begin() { for (const s of this.sets.values()) s.n = 0; }
  /** Returns false when the prop can't be drawn here, so the caller can fall back. */
  put(p: Prop): boolean {
    const s = this.sets.get(p.kind); if (!s || s.n >= this.room(p.kind)) return false; this.m.makeRotationY(p.a).scale(this.s.set(p.w, 1, 1)).setPosition(p.x, p.y, p.z);
    for (const im of s.im) { im.setMatrixAt(s.n, this.m); if (im.instanceColor) im.setColorAt(s.n, p.color); } s.n++; return true;
  }
  end() { for (const s of this.sets.values()) for (const im of s.im) { im.count = s.n; im.visible = s.n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
  /** The shapes and materials are shared between neighborhoods, so only the instance lists go. */
  dispose() { for (const s of this.sets.values()) for (const im of s.im) im.dispose(); this.group.removeFromParent(); this.group.clear(); }
}
