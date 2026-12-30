import * as THREE from 'three';
import { modelBytes } from './models';
import { Plan, type HomeData, type Spot } from './plan';
import { newLoader } from './props';

export interface Pose { x: number; z: number; yaw: number; pitch: number }
/** A place to stand in the home. Without `at`, it's the view its room was made with. */
interface Stop { name: string; line: string; home: string; at?: [x: number, z: number, yaw: number] }
export const STOPS: Stop[] = [
  { name: 'Entry', home: 'entry', line: 'Through the front door, with the stairs ahead', at: [0, 2.7, 0] },
  { name: 'Living room', home: 'living_kitchen', line: 'Oak floors, a fireplace and light from two sides' },
  { name: 'Kitchen', home: 'living_kitchen', line: 'An island with stools, stone counters and room to cook', at: [-7.55, 1.1, -0.95] },
  { name: 'Dining room', home: 'dining', line: 'Space for the whole family, just off the entry' },
  { name: 'Bedroom', home: 'bedroom', line: 'A quiet room with space for a king bed' },
  { name: 'Bathroom', home: 'bathroom', line: 'A soaking tub, a walk-in shower and a marble counter' },
];
/** The picture shown for a stop. */
export const roomPicture = (s: Stop) => `./models/rooms/${s.name.toLowerCase().replace(' ', '-')}.jpg`;

/**
 * A furnished example home with its light baked in. It isn't the inside of the house on the map, and the site says so.
 * The room the visitor is in and the ones next to it are kept in memory, the current one in full detail on computers.
 */
export class Rooms {
  readonly scene = new THREE.Scene(); private loader = newLoader(); private parts = new Map<string, { group: THREE.Group; full: boolean }>(); private asked = new Set<string>(); private gone = false; private ticket = 0;
  private plan?: Plan; private at: Spot = [0, 0, 0]; private door?: THREE.Object3D; private swing = 0; private room = '';
  /** The room the visitor is in, as a number in STOPS. */
  stop = 0;
  constructor(private phone: boolean) { this.scene.background = new THREE.Color('#dfe9ef'); }

  /** Can the visitor walk to this stop from where they are? */
  reachable(k: number) { return !!STOPS[k] && !!this.plan; }

  private async load(name: string): Promise<THREE.Group> {
    const { scene } = await this.loader.parseAsync(await modelBytes(name), ''); scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const m = o.material as THREE.MeshBasicMaterial; m.toneMapped = false; if (m.map) m.map.anisotropy = 8; }); return scene;
  }
  /** Puts a room of the home in place, swapping the light version for the full one without a gap. */
  private async part(room: string, full: boolean): Promise<void> {
    const have = this.parts.get(room), key = `${room}${full}`; if ((have && (have.full || !full)) || this.asked.has(key)) return; this.asked.add(key);
    try {
      const group = await this.load(`home/${room}${full || room === 'outside' ? '' : '_m'}`), old = this.parts.get(room); if (this.gone || (old && old.full && !full)) { free(group); return; }
      this.scene.add(group); this.parts.set(room, { group, full }); if (old) { old.group.removeFromParent(); free(old.group); } if (room === 'entry') { this.door = group.getObjectByName('door'); if (this.door) this.door.rotation.y = this.swing; }
    } finally { this.asked.delete(key); }
  }
  /** Loads what can be seen from a room, then lets go of what can't. */
  private around(room: string) {
    this.room = room; const keep = new Set([room, 'outside', ...this.plan!.neighbors(room)]); if (this.plan!.data.rooms[room]!.y > 1) keep.add('entry'); for (const n of keep) void this.part(n, false).catch((e) => console.warn('A room next door did not load', e));
    if (!this.phone) void this.part(room, true).catch((e) => console.warn('Keeping the light version', e));
    for (const [n, p] of this.parts) { if (keep.has(n)) continue; p.group.removeFromParent(); free(p.group); this.parts.delete(n); }
  }

  /** Loads a stop and returns where to stand, or null if something newer was asked for meanwhile. */
  async go(k: number): Promise<(Pose & { floor: number }) | null> {
    const s = STOPS[k]!, mine = ++this.ticket;
    if (!this.plan) { const d = (await (await fetch('./models/home/walk.json')).json()) as HomeData; this.plan ??= new Plan(d, Object.keys(d.rooms)); } if (mine !== this.ticket || this.gone) return null;
    await Promise.all([this.part('outside', false), this.part(s.home, false), ...this.plan.neighbors(s.home).map((n) => this.part(n, false))]); if (mine !== this.ticket || this.gone) return null;
    const p = this.pose(k); this.at = this.plan.nearest(p.x, p.z, this.level(k)) ?? this.at; this.stop = k; this.around(s.home); return { ...p, x: this.at[0], z: this.at[1], floor: this.plan.height(...this.at) };
  }
  private level(k: number) { return this.plan!.data.rooms[STOPS[k]!.home]!.y > 1 ? 1 : 0; }
  private pose(k: number): Pose { const s = STOPS[k]!, v = this.plan!.data.rooms[s.home]!.view; return s.at ? { x: s.at[0], z: s.at[1], yaw: s.at[2], pitch: -0.05 } : { x: v[0], z: v[1], yaw: v[2], pitch: v[3] }; }

  /** The way on foot to a stop, and which way to face there. */
  walkTo(k: number): { points: [number, number][]; yaw: number } | null { const p = this.pose(k), points = this.plan!.route(this.at, [p.x, p.z, this.level(k)]); return points && { points, yaw: p.yaw }; }
  /** The way on foot to a spot on the floor the visitor pressed. */
  walkNear(x: number, z: number): [number, number][] | null { if (!this.plan) return null; return this.plan.route(this.at, [x, z, this.at[2]]); }

  /** Keeps the visitor off walls and furniture. */
  hold(x: number, z: number): [number, number] {
    // The front door lets people out
    if (this.plan && z > 3.2 && Math.abs(x) < 0.3 && this.at[2] === 0) return [x, Math.min(z, 3.75)];
    return this.plan ? this.plan.slide(this.at, x, z) : [x, z];
  }
  /** Follows the visitor. Returns the height of the floor, and whether they changed room or walked out of the front door. */
  track(x: number, z: number, dt: number): { floor: number; moved: boolean; out: boolean } {
    const p = this.plan; if (!p) return { floor: 0, moved: false, out: false };
    this.at = [x, z, p.levelAt(x, z, this.at[2])]; const room = p.roomAt(...this.at); let k = this.stop;
    if (room) { k = room === 'living_kitchen' ? (x > -7.9 ? 2 : 1) : STOPS.findIndex((s) => s.home === room); if (room !== this.room) this.around(room); }
    const moved = k !== this.stop && k >= 0; if (moved) this.stop = k;
    // The front door opens for someone walking up to it from inside
    const want = this.at[2] === 0 && Math.abs(x) < 0.9 && z > 2.75 ? 1.3 : 0; this.swing += (want - this.swing) * Math.min(1, dt * 3.2); if (this.door) this.door.rotation.y = this.swing;
    return { floor: p.height(...this.at), moved, out: this.at[2] === 0 && z > 3.62 };
  }
  private clear() { for (const p of this.parts.values()) { p.group.removeFromParent(); free(p.group); } this.parts.clear(); this.door = undefined; }
  dispose() { this.gone = true; this.ticket++; this.clear(); }
}
function free(g: THREE.Object3D) { g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); } }); }
