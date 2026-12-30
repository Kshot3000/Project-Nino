import * as THREE from 'three';
import { modelBytes } from './models';
import { Plan, type HomeData, type Spot } from './plan';
import { newLoader } from './props';

export interface Pose { x: number; z: number; yaw: number; pitch: number }
/**
 * A place to stand. Rooms of the joined home name themselves in `home` and are reached on foot.
 * The others are separate rooms with one file each, reached with a fade, until the joined home has them too.
 */
interface Stop { name: string; line: string; home?: string; file?: string; at?: [x: number, z: number, yaw: number] }
/** The rooms of public/models/home that exist so far. Adding the upstairs here opens the stairs. */
const HOME = ['entry', 'living_kitchen', 'dining'];
export const STOPS: Stop[] = [
  { name: 'Entry', home: 'entry', line: 'Through the front door, with the stairs ahead', at: [0, 2.7, 0] },
  { name: 'Living room', home: 'living_kitchen', line: 'Oak floors, a fireplace and light from two sides' },
  { name: 'Kitchen', home: 'living_kitchen', line: 'An island with stools, stone counters and room to cook', at: [-7.55, 1.1, -0.95] },
  { name: 'Dining room', home: 'dining', line: 'Space for the whole family, just off the entry' },
  { name: 'Bedroom', file: 'bedroom', line: 'A quiet room with space for a king bed' },
  { name: 'Bathroom', file: 'bathroom', line: 'A soaking tub, a walk-in shower and a marble counter' },
];
/** The picture shown for a stop. */
export const roomPicture = (s: Stop) => `./models/rooms/${s.name.toLowerCase().replace(' ', '-')}.jpg`;

/**
 * A furnished example home with its light baked in. It isn't the inside of the house on the map, and the site says so.
 * The room the visitor is in and the ones next to it are kept in memory, the current one in full detail on computers.
 */
export class Rooms {
  readonly scene = new THREE.Scene(); private loader = newLoader(); private parts = new Map<string, { group: THREE.Group; full: boolean }>(); private asked = new Set<string>(); private gone = false; private ticket = 0;
  private plan?: Plan; private at: Spot = [0, 0, 0]; private solo?: { file: string; view: Pose; box: THREE.Box3 }; private door?: THREE.Object3D; private swing = 0; private lid?: THREE.Mesh;
  /** The room the visitor is in, as a number in STOPS. */
  stop = 0;
  constructor(private phone: boolean) { this.scene.background = new THREE.Color('#dfe9ef'); }

  /** Can the visitor walk to this stop from where they are? */
  reachable(k: number) { return !!STOPS[k]!.home && !!this.plan && !this.solo; }

  private async load(name: string): Promise<THREE.Group> {
    const { scene } = await this.loader.parseAsync(await modelBytes(name), ''); scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const m = o.material as THREE.MeshBasicMaterial; m.toneMapped = false; if (m.map) m.map.anisotropy = 8; }); return scene;
  }
  /** Puts a room of the home in place, swapping the light version for the full one without a gap. */
  private async part(room: string, full: boolean): Promise<void> {
    const have = this.parts.get(room), key = `${room}${full}`; if ((have && (have.full || !full)) || this.asked.has(key)) return; this.asked.add(key);
    try {
      const group = await this.load(`home/${room}${full || room === 'outside' ? '' : '_m'}`), old = this.parts.get(room); if (this.gone || this.solo || (old && old.full && !full)) { free(group); return; }
      this.scene.add(group); this.parts.set(room, { group, full }); if (old) { old.group.removeFromParent(); free(old.group); } if (room === 'entry') { this.door = group.getObjectByName('door'); if (this.door) this.door.rotation.y = this.swing; }
    } finally { this.asked.delete(key); }
  }
  /** Loads what can be seen from a room, then lets go of what can't. */
  private around(room: string) {
    const keep = new Set([room, 'outside', ...this.plan!.neighbors(room)]); for (const n of keep) void this.part(n, false).catch((e) => console.warn('A room next door did not load', e));
    if (!this.phone) void this.part(room, true).catch((e) => console.warn('Keeping the light version', e));
    for (const [n, p] of this.parts) { if (keep.has(n)) continue; p.group.removeFromParent(); free(p.group); this.parts.delete(n); }
  }

  /** Loads a stop and returns where to stand, or null if something newer was asked for meanwhile. */
  async go(k: number): Promise<(Pose & { floor: number }) | null> {
    const s = STOPS[k]!, mine = ++this.ticket;
    if (s.file) {
      const group = await this.load(`rooms/${s.file}${this.phone ? '_m' : ''}`); if (mine !== this.ticket || this.gone) { free(group); return null; }
      this.clear(); this.scene.add(group); this.parts.set(s.file, { group, full: true }); const box = new THREE.Box3(); group.traverse((o) => { if (o instanceof THREE.Mesh && o.name.startsWith(s.file!)) box.expandByObject(o, true); });
      const v = group.getObjectByName('view')!, e = new THREE.Euler().setFromQuaternion(v.getWorldQuaternion(new THREE.Quaternion()), 'YXZ'), p = v.getWorldPosition(new THREE.Vector3()), view = { x: p.x, z: p.z, yaw: e.y, pitch: e.x };
      this.solo = { file: s.file, view, box }; this.stop = k; return { ...view, floor: 0 };
    }
    if (!this.plan) this.plan = new Plan((await (await fetch('./models/home/walk.json')).json()) as HomeData, HOME); if (mine !== this.ticket || this.gone) return null;
    if (this.solo) { this.clear(); this.solo = undefined; }
    await Promise.all([this.part('outside', false), this.part(s.home!, false), ...this.plan.neighbors(s.home!).map((n) => this.part(n, false))]); if (mine !== this.ticket || this.gone) return null;
    if (!HOME.includes('upstairs_hall') && !this.lid) this.scene.add(this.lid = upperWalls());
    const p = this.pose(k); this.at = this.plan.nearest(p.x, p.z, this.level(k)) ?? this.at; this.stop = k; this.around(s.home!); return { ...p, x: this.at[0], z: this.at[1], floor: this.plan.height(...this.at) };
  }
  private level(k: number) { return this.plan!.data.rooms[STOPS[k]!.home!]!.y > 1 ? 1 : 0; }
  private pose(k: number): Pose { const s = STOPS[k]!, v = this.plan!.data.rooms[s.home!]!.view; return s.at ? { x: s.at[0], z: s.at[1], yaw: s.at[2], pitch: -0.05 } : { x: v[0], z: v[1], yaw: v[2], pitch: v[3] }; }

  /** The way on foot to a stop, and which way to face there. */
  walkTo(k: number): { points: [number, number][]; yaw: number } | null { const p = this.pose(k), points = this.plan!.route(this.at, [p.x, p.z, this.level(k)]); return points && { points, yaw: p.yaw }; }
  /** The way on foot to a spot on the floor the visitor pressed. */
  walkNear(x: number, z: number): [number, number][] | null { if (this.solo || !this.plan) return null; return this.plan.route(this.at, [x, z, this.at[2]]); }

  /** Keeps the visitor off walls and furniture. */
  hold(x: number, z: number): [number, number] {
    if (this.solo) { const b = this.solo.box, c = THREE.MathUtils.clamp; return [c(x, b.min.x + 0.6, b.max.x - 0.6), c(z, b.min.z + 0.55, b.max.z - 0.55)]; }
    // The front door lets people out
    if (this.plan && z > 3.2 && Math.abs(x) < 0.3 && this.at[2] === 0) return [x, Math.min(z, 3.75)];
    return this.plan ? this.plan.slide(this.at, x, z) : [x, z];
  }
  /** Follows the visitor. Returns the height of the floor, and whether they changed room or walked out of the front door. */
  track(x: number, z: number, dt: number): { floor: number; moved: boolean; out: boolean } {
    const p = this.plan; if (this.solo || !p) return { floor: 0, moved: false, out: false };
    this.at = [x, z, p.levelAt(x, z, this.at[2])]; const room = p.roomAt(...this.at), was = STOPS[this.stop]?.home; let k = this.stop;
    if (room) { k = room === 'living_kitchen' ? (x > -7.9 ? 2 : 1) : STOPS.findIndex((s) => s.home === room); if (room !== was) this.around(room); }
    const moved = k !== this.stop && k >= 0; if (moved) this.stop = k;
    // The front door opens for someone walking up to it from inside
    const want = this.at[2] === 0 && Math.abs(x) < 0.9 && z > 2.75 ? 1.3 : 0; this.swing += (want - this.swing) * Math.min(1, dt * 3.2); if (this.door) this.door.rotation.y = this.swing;
    return { floor: p.height(...this.at), moved, out: this.at[2] === 0 && z > 3.62 };
  }
  private clear() { for (const p of this.parts.values()) { p.group.removeFromParent(); free(p.group); } this.parts.clear(); this.door = undefined; if (this.lid) { this.lid.removeFromParent(); this.lid.geometry.dispose(); this.lid = undefined; } }
  dispose() { this.gone = true; this.ticket++; this.clear(); }
}
/** Plain walls and a ceiling above the stairs, so there's no open sky until the upstairs hall is in HOME. Seen from inside only. */
function upperWalls() {
  const tone = (c: string) => new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide, toneMapped: false }), box = new THREE.Mesh(new THREE.BoxGeometry(3.92, 2.75, 7.02), ['#ddd5cb', '#d6cec4', '#e6e0d8', '#e6e0d8', '#d9d1c7', '#d2cac0'].map(tone));
  box.position.set(0, 4.13, 0); return box;
}
function free(g: THREE.Object3D) { g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); } }); }
