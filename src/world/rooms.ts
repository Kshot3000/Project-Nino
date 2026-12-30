import * as THREE from 'three';
import { modelBytes } from './models';
import { Plan, type HomeData, type Spot } from './plan';
import { newLoader } from './props';

export interface Pose { x: number; z: number; yaw: number; pitch: number }
/** A place to stand in the home. Without `at`, it's the view its room was made with. */
interface Stop { name: string; line: string; home: string; at?: [x: number, z: number, yaw: number] }
export const STOPS: Stop[] = [
  { name: 'Entry', home: 'entry', line: 'Through the front door, with every room just off it', at: [0, 2.7, 0] },
  { name: 'Living room', home: 'living_kitchen', line: 'Oak floors, a fireplace and light from two sides' },
  { name: 'Kitchen', home: 'living_kitchen', line: 'An island with stools, stone counters and room to cook', at: [-7.55, 1.1, -0.95] },
  { name: 'Dining room', home: 'dining', line: 'Space for the whole family, just off the entry' },
  { name: 'Bedroom', home: 'bedroom', line: 'A quiet room with space for a king bed' },
  { name: 'Bathroom', home: 'bathroom', line: 'A soaking tub, a walk-in shower and a marble counter' },
];
/** The picture shown for a stop. */
export const roomPicture = (s: Stop, stairs: boolean) => `./models/rooms/${s.name.toLowerCase().replace(' ', '-')}${!stairs && ['entry', 'living_kitchen'].includes(s.home) ? '-one-floor' : ''}.jpg`;

/**
 * A furnished example home with its light baked in. It isn't the inside of the house on the map, and the site says so.
 * A one-story listing gets the same rooms on one floor: a wall stands where the stairs were, and the bedroom and bathroom
 * are reached with a fade, at ground level behind a closed door.
 * The room the visitor is in and the ones next to it are kept in memory, the current one in full detail on computers.
 */
export class Rooms {
  readonly scene = new THREE.Scene(); private loader = newLoader(); private parts = new Map<string, { group: THREE.Group; full: boolean }>(); private asked = new Set<string>(); private gone = false; private ticket = 0;
  private plan?: Plan; private at: Spot = [0, 0, 0]; private door?: THREE.Object3D; private swing = 0; private room = '';
  /** The room the visitor is in, as a number in STOPS. */
  stop = 0;
  private closed = new THREE.Group(); private data?: HomeData;
  constructor(private phone: boolean, private stairs: boolean) { this.scene.background = new THREE.Color('#dfe9ef'); this.scene.add(this.closed); }

  /** Can the visitor walk to this stop from where they are? */
  reachable(k: number) { return !!this.plan?.names.includes(STOPS[k]!.home); }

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
    this.room = room; const keep = new Set([room, 'outside', ...this.plan!.neighbors(room)]); if (this.stairs && this.plan!.data.rooms[room]!.y > 1) keep.add('entry'); for (const n of keep) void this.part(n, false).catch((e) => console.warn('A room next door did not load', e));
    if (!this.phone) void this.part(room, true).catch((e) => console.warn('Keeping the light version', e));
    for (const [n, p] of this.parts) { if (keep.has(n)) continue; p.group.removeFromParent(); free(p.group); this.parts.delete(n); }
  }

  /** Loads a stop and returns where to stand, or null if something newer was asked for meanwhile. */
  async go(k: number): Promise<(Pose & { floor: number }) | null> {
    const s = STOPS[k]!, mine = ++this.ticket;
    this.data ??= (await (await fetch('./models/home/walk.json')).json()) as HomeData; if (mine !== this.ticket || this.gone) return null;
    const all = Object.keys(this.data.rooms), up = this.data.rooms[s.home]!.y > 1, names = this.stairs ? all : up ? [s.home] : all.filter((n) => this.data!.rooms[n]!.y < 1);
    if (!this.plan?.names.includes(s.home)) this.plan = new Plan(this.data, names);
    await Promise.all([this.part('outside', false), this.part(s.home, false), ...this.plan.neighbors(s.home).map((n) => this.part(n, false))]); if (mine !== this.ticket || this.gone) return null;
    if (!this.stairs) this.oneFloor(s.home, up);
    const p = this.pose(k); this.at = this.plan.nearest(p.x, p.z, this.level(k)) ?? this.at; this.stop = k; this.around(s.home); return { ...p, x: this.at[0], z: this.at[1], floor: this.plan.height(...this.at) };
  }
  /** Closes off the stairs, or the doorway of an upstairs room, which then has the garden at its own floor level. */
  private oneFloor(room: string, up: boolean) {
    const y = up ? this.data!.rooms[room]!.y : 0; this.parts.get('outside')?.group.position.setY(y); free(this.closed); this.closed.clear();
    const box = (c: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.closed.add(m); };
    // A white panelled door in a wall that runs along z, seen from the side `face` points to
    const door = (x: number, z0: number, z1: number, face: number) => {
      const slab = (c: string, y0: number, y1: number, a: number, b: number, t: number) => box(c, Math.min(x, x + face * t), y + y0, a, Math.max(x, x + face * t), y + y1, b);
      slab('#e3ddd4', 0, 2.08, z0, z1, 0.012);
      for (const [y0, y1] of [[0.2, 0.92], [1.06, 1.92]] as const) { slab('#c3baae', y0, y1, z0 + 0.13, z1 - 0.13, 0.016); slab('#e8e2da', y0 + 0.012, y1 - 0.012, z0 + 0.142, z1 - 0.142, 0.02); }
      slab('#b08d4c', 0.98, 1.02, z0 + 0.05, z0 + 0.09, 0.07); return slab;
    };
    if (!up) { // Two sides of the stairs, each with a base and a crown, and two closed doors on the long one
      const X = 0.8, Z = 1.97; box('#d9d0c5', X, 0, -3.5, 0.9, 2.76, Z); box('#cfc5b9', X, 0, 1.91, 1.96, 2.76, Z);
      for (const [y0, y1, c, d] of [[0, 0.14, '#ebe6df', 0.018], [2.64, 2.76, '#e6e0d8', 0.05]] as const) { box(c, X - d, y0, -3.5, X, y1, Z + d); box(c, X - d, y0, Z, 1.96, y1, Z + d); }
      for (const z of [-1.95, 0.55]) { const slab = door(X, z - 0.42, z + 0.42, -1); for (const [y0, y1, a, b] of [[0, 2.08, z - 0.52, z - 0.42], [0, 2.08, z + 0.42, z + 0.52], [2.08, 2.2, z - 0.54, z + 0.54]] as const) slab('#eee9e2', y0, y1, a, b, 0.032); }
      // Light falls off toward the floor and into the corners, as it does on the baked walls
      this.closed.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const g = o.geometry as THREE.BoxGeometry, q = g.getAttribute('position'), c = new Float32Array(q.count * 3); for (let n = 0; n < q.count; n++) c.fill(0.93 + 0.07 * Math.min(1, (q.getY(n) + o.position.y) / 1.6) - 0.05 * Math.max(0, -(q.getZ(n) + o.position.z) / 3.5), n * 3, n * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); (o.material as THREE.MeshBasicMaterial).vertexColors = true; });
      return;
    }
    const d = this.data!.doors.find((q) => q.b === room)!.rect, x = (d[0] + d[2]) / 2; box('#dfd9d0', x - 0.02, y, d[1] - 0.06, x + 0.02, y + 2.3, d[3] + 0.06);
    const face = room === 'bedroom' ? -1 : 1; door(x + face * 0.02, d[1], d[3], face);
    this.closed.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshBasicMaterial).color.multiplyScalar(0.78); }); // these rooms are dimmer than the entry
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
  dispose() { this.gone = true; this.ticket++; this.clear(); free(this.closed); }
}
function free(g: THREE.Object3D) { g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose(); } }); }
