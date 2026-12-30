import * as THREE from 'three';
import { modelBytes } from './models';
import { newLoader } from './props';

/** A place to stand. Without x, z and yaw, it's where the model's own "view" node points. */
interface Stop { name: string; file: string; line: string; x?: number; z?: number; yaw?: number }
export const STOPS: Stop[] = [
  { name: 'Living room', file: 'living_kitchen', line: 'Oak floors, a fireplace and light from two sides' },
  { name: 'Kitchen', file: 'living_kitchen', line: 'An island with stools, stone counters and room to cook', x: -0.4, z: 0.9, yaw: -0.95 },
  { name: 'Dining room', file: 'dining', line: 'Space for the whole family, just off the kitchen' },
  { name: 'Bedroom', file: 'bedroom', line: 'A quiet room with space for a king bed' },
  { name: 'Bathroom', file: 'bathroom', line: 'A soaking tub, a walk-in shower and a marble counter' },
];
export interface Pose { x: number; z: number; yaw: number; pitch: number }

/**
 * Furnished example rooms with their light baked in. They aren't the inside of the house on the map, and the site says so.
 * One room is in memory at a time, because its textures are large.
 */
export class Rooms {
  readonly scene = new THREE.Scene(); private file = ''; private room?: THREE.Group; private view: Pose = { x: 0, z: 0, yaw: 0, pitch: -0.05 }; private box = new THREE.Box3(); private ticket = 0;
  constructor(private phone: boolean) { this.scene.background = new THREE.Color('#dfe9ef'); }

  /** Is this stop in the room that's already showing? Then the camera can walk there. */
  here(k: number) { return this.file === STOPS[k]!.file; }
  /** Loads the room for a stop and returns where to stand, or null if something newer was asked for meanwhile. */
  async go(k: number): Promise<Pose | null> {
    const s = STOPS[k]!, mine = ++this.ticket;
    if (s.file !== this.file) {
      const { scene } = await newLoader().parseAsync(await modelBytes(`rooms/${s.file}${this.phone ? '_m' : ''}`), ''); if (mine !== this.ticket) { free(scene); return null; }
      this.clear(); scene.updateMatrixWorld(true); this.file = s.file; this.room = scene; this.scene.add(scene); this.box.makeEmpty();
      scene.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const m = o.material as THREE.MeshBasicMaterial; m.toneMapped = false; if (m.map) m.map.anisotropy = 8; if (o.name.startsWith(s.file)) this.box.expandByObject(o, true); });
      const v = scene.getObjectByName('view'); if (v) { const e = new THREE.Euler().setFromQuaternion(v.getWorldQuaternion(new THREE.Quaternion()), 'YXZ'), p = v.getWorldPosition(new THREE.Vector3()); this.view = { x: p.x, z: p.z, yaw: e.y, pitch: e.x }; }
    }
    return s.x === undefined ? this.view : { x: s.x, z: s.z!, yaw: s.yaw!, pitch: -0.1 };
  }
  clampTo(x: number, z: number): [number, number] { const b = this.box, c = THREE.MathUtils.clamp; return [c(x, b.min.x + 0.6, b.max.x - 0.6), c(z, b.min.z + 0.55, b.max.z - 0.55)]; }
  private clear() { if (this.room) { this.room.removeFromParent(); free(this.room); this.room = undefined; } this.file = ''; }
  dispose() { this.ticket++; this.clear(); }
}
function free(g: THREE.Object3D) { g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); } }); }
