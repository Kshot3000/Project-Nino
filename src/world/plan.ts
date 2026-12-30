/** Where a visitor can walk in the example home. Rectangles are [x0, z0, x1, z1] in metres; see public/models/README.md. */
type Rect = [number, number, number, number];
export interface HomeData {
  rooms: Record<string, { y: number; floor: Rect[]; view: [number, number, number, number] }>;
  doors: { a: string; b: string; rect: Rect }[];
  stairs: { a: string; b: string; rect: Rect; from: [number, number, number]; to: [number, number, number] }[];
  blocks: { room: string; rect: Rect }[];
}
const has = (r: Rect, x: number, z: number) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
/** Half a person's width, and the spacing of the grid that routes are found on. */
const BODY = 0.24, CELL = 0.1;
const AROUND = Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 4) * BODY, Math.sin((i * Math.PI) / 4) * BODY]);
export type Spot = [x: number, z: number, level: number];

export class Plan {
  /** Level 0 is the ground floor and the stairs; level 1 is upstairs. */
  private open: Rect[][] = [[], []]; private shut: Rect[][] = [[], []]; readonly stairs?: HomeData['stairs'][number];
  constructor(readonly data: HomeData, readonly names: string[]) {
    const level = (n: string) => (data.rooms[n]!.y > 1 ? 1 : 0), ready = (n: string) => names.includes(n);
    for (const n of names) this.open[level(n)]!.push(...data.rooms[n]!.floor);
    for (const d of data.doors) if (ready(d.a) && ready(d.b)) this.open[level(d.a)]!.push(d.rect);
    for (const b of data.blocks) if (ready(b.room)) this.shut[level(b.room)]!.push(b.rect);
    const s = data.stairs.find((t) => ready(t.a) && ready(t.b));
    if (s) { // Each level reaches a step past the top of the stairs, so a body can cross from one to the other
      this.stairs = s; const [x0, z0, x1] = s.rect; this.open[0]!.push(s.rect, [x0, z0 - 0.6, x1, z0]); this.open[1]!.push([x0, z0, x1, z0 + 0.6]);
    }
  }
  private inside(x: number, z: number, level: number) { return this.open[level]!.some((r) => has(r, x, z)); }
  /** Is there room for a person here? Walls are felt at eight points around them, furniture by distance, since some pieces are thin. */
  fits(x: number, z: number, level: number, size = 1) {
    const body = BODY * size; if (!this.inside(x, z, level) || !AROUND.every(([a, b]) => this.inside(x + a * size, z + b * size, level))) return false;
    return !this.shut[level]!.some((r) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3])) < body - 0.001);
  }

  /** The level after moving to a spot: it changes at the top step. */
  levelAt(x: number, z: number, level: number): number {
    const s = this.stairs; if (!s || x < s.rect[0] - 0.05 || x > s.rect[2] + 0.05) return level;
    if (level === 0 && z < s.rect[1]) return 1;
    return level === 1 && z >= s.rect[1] && z < s.rect[1] + 0.6 ? 0 : level;
  }
  /** Height of the floor. */
  height(x: number, z: number, level: number): number {
    const s = this.stairs; if (level) return s?.to[2] ?? 3.04; if (!s || !has(s.rect, x, z)) return 0;
    return s.from[2] + (s.to[2] - s.from[2]) * Math.min(1, Math.max(0, (z - s.from[1]) / (s.to[1] - s.from[1])));
  }
  roomAt(x: number, z: number, level: number): string | undefined {
    return this.names.find((n) => (this.data.rooms[n]!.y > 1 ? 1 : 0) === level && this.data.rooms[n]!.floor.some((r) => has(r, x, z)));
  }
  neighbors(room: string): string[] { return [...this.data.doors, ...this.data.stairs].flatMap((d) => (d.a === room ? [d.b] : d.b === room ? [d.a] : [])).filter((n) => this.names.includes(n)); }

  /** Moves towards a spot, sliding along walls and furniture. */
  slide(from: Spot, x: number, z: number): [number, number] {
    const [x0, z0, l] = from; for (const [a, b] of [[x, z], [x, z0], [x0, z]] as const) if (this.fits(a, b, l)) return [a, b]; return [x0, z0];
  }

  /** The nearest spot with room to stand. */
  nearest(x: number, z: number, level: number): Spot | null {
    for (let r = 0; r < 2.5; r += CELL) for (let i = 0, n = Math.max(1, Math.ceil(r * 40)); i < n; i++) { const a = (i / n) * Math.PI * 2, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (this.fits(u, v, level)) return [u, v, level]; }
    return null;
  }

  /** The way from one spot to another, through doorways and up the stairs, or null when there is none. */
  route(from: Spot, to: Spot): [number, number][] | null {
    const a = this.nearest(...from), b = this.nearest(...to); if (!a || !b) return null;
    const id = (i: number, j: number, l: number) => (i + 512) * 2048 + (j + 512) * 2 + l, cell = (v: number) => Math.round(v / CELL), goal = id(cell(b[0]), cell(b[1]), b[2]);
    interface Node { i: number; j: number; l: number; g: number; f: number; from?: Node }
    const start: Node = { i: cell(a[0]), j: cell(a[1]), l: a[2], g: 0, f: 0 }, heap = [start], best = new Map<number, number>(), closed = new Set<number>(); let end: Node | undefined;
    const push = (n: Node) => { let k = heap.push(n) - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p]!.f <= heap[k]!.f) break; [heap[p], heap[k]] = [heap[k]!, heap[p]!]; k = p; } };
    const pop = () => { const top = heap[0]!, last = heap.pop()!; if (heap.length) { heap[0] = last; for (let k = 0; ;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c]!.f < heap[m]!.f) m = c; if (m === k) break; [heap[m], heap[k]] = [heap[k]!, heap[m]!]; k = m; } } return top; };
    while (heap.length) {
      const n = pop(), key = id(n.i, n.j, n.l); if (closed.has(key)) continue; closed.add(key); if (key === goal) { end = n; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const i = n.i + di, j = n.j + dj, x = i * CELL, z = j * CELL, l = this.levelAt(x, z, n.l), k = id(i, j, l); if (closed.has(k) || !(this.fits(x, z, l) || k === goal)) continue;
        // Keeping a little clear of furniture looks more natural than brushing past it
        const near = [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].some(([u, v]) => !this.fits(x + u!, z + v!, l)), g = n.g + Math.hypot(di, dj) * (near ? 1.5 : 1); if (g >= (best.get(k) ?? 1e9)) continue;
        best.set(k, g); push({ i, j, l, g, f: g + Math.hypot(x - b[0], z - b[1]) / CELL, from: n });
      }
    }
    if (!end) return null; const cells: Spot[] = []; for (let n: Node | undefined = end; n; n = n.from) cells.unshift([n.i * CELL, n.j * CELL, n.l]);
    cells[0] = a; cells.push(b); // The exact ends, since the grid rounds them
    // Pull the route tight: skip ahead to the furthest spot that can be reached in a straight line
    const out: [number, number][] = []; let k = 0;
    while (k < cells.length - 1) { let m = Math.min(cells.length - 1, k + 90); while (m > k + 1 && !this.clear(cells[k]!, cells[m]!)) m--; out.push([cells[m]![0], cells[m]![1]]); k = m; }
    return out;
  }
  private clear(a: Spot, b: Spot): boolean {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 0.04)); let l = a[2]; for (let i = 1; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n; l = this.levelAt(x, z, l); if (!this.fits(x, z, l)) return false; } return l === b[2];
  }
}
