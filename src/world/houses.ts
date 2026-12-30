import * as THREE from 'three';
import type { Building, Quality, Rect } from '../types';
import { clamp, mainWing, pick, rng, twoStory } from '../util';
import { Batch, rgb, type V3 } from './batch';
import type { Prop } from './props';
import type { Materials } from './materials';

const SIDING = ['#f4f1ea', '#e9e2d3', '#cfd6d8', '#a9b7bf', '#b9c2ae', '#d9cbb2', '#8d9ba3', '#f0ead8', '#c8b79c', '#75838c'].map(rgb);
const BRICK = ['#a4604a', '#8f4b3a', '#b17f61', '#9c7560', '#7a4135', '#bb9a7c', '#a8745a'].map(rgb);
const ROOF = ['#6b6660', '#57534f', '#7b6a5a', '#4a4b50', '#83766a', '#5d4f47'].map(rgb);
const DOOR = ['#8c2f26', '#1f3b4d', '#2d2a28', '#29523f', '#6b3f22', '#d7a339', '#f2efe8'].map(rgb);
const SHUTTER = ['#23303a', '#2f4a3c', '#5a2724', '#2b2b2d', '#3c4f63'].map(rgb);
const WHITE = rgb('#f3f1ec'), CREAM = rgb('#e6dfcf'), STONE = rgb('#b7b1a5'), DARK = rgb('#34363a'), TAN = rgb('#8d7a64');

interface Kit { wall: Batch; brick: Batch; roof: Batch; trim: Batch; glass: Batch; glow: Batch; metal(): Batch }
export type Shrub = [x: number, z: number, size: number, flower: number];

type Axis = 'x' | 'z';
interface Wing { r: Rect; eave: number; rise: number; axis: Axis; hip: boolean }

/** A wall panel: along = local axis the wall runs on, out = direction it faces. */
interface Face { axis: Axis; at: number; out: 1 | -1; a: number; b: number }

const inside = (r: Rect, x: number, z: number, m = 0) => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m;
const pt = (f: Face, u: number, y: number, o: number): V3 => (f.axis === 'x' ? [u, y, f.at + f.out * o] : [f.at + f.out * o, y, u]);
const nrm = (f: Face): V3 => (f.axis === 'x' ? [0, 0, f.out] : [f.out, 0, 0]);
const facesOf = (r: Rect): Face[] => [
  { axis: 'x', at: r[3], out: 1, a: r[0], b: r[2] }, { axis: 'x', at: r[1], out: -1, a: r[0], b: r[2] },
  { axis: 'z', at: r[2], out: 1, a: r[1], b: r[3] }, { axis: 'z', at: r[0], out: -1, a: r[1], b: r[3] },
];

/** Box sitting on a wall: u range along it, y range, depth out from it. */
function slab(b: Batch, f: Face, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, col: V3, skip = 'y') {
  const lo = Math.min(f.at + f.out * d0, f.at + f.out * d1), hi = Math.max(f.at + f.out * d0, f.at + f.out * d1);
  if (f.axis === 'x') b.box(u0, y0, lo, u1, y1, hi, col, skip); else b.box(lo, y0, u0, hi, y1, u1, col, skip);
}

export function windowOn(k: Kit, f: Face, u: number, y: number, w: number, h: number, seed: number, frame: V3, lite: boolean, shutter?: V3) {
  const u0 = u - w / 2, u1 = u + w / 2, n = nrm(f);
  // u must run the same way as cross(up, normal), which the glass shader uses for depth.
  const flip = f.axis === 'x' ? f.out < 0 : f.out > 0;
  const uv: [number, number][] = flip ? [[w, 0], [0, 0], [0, h], [w, h]] : [[0, 0], [w, 0], [w, h], [0, h]];
  k.glass.face([pt(f, u0, y, 0.02), pt(f, u1, y, 0.02), pt(f, u1, y + h, 0.02), pt(f, u0, y + h, 0.02)], n, [seed, w, h], uv);
  const t = 0.09, back = f.out > 0 ? (f.axis === 'x' ? 'z' : 'x') : f.axis === 'x' ? 'Z' : 'X';
  if (lite) {
    k.trim.face([pt(f, u0 - t, y - t, 0.012), pt(f, u1 + t, y - t, 0.012), pt(f, u1 + t, y + h + t, 0.012), pt(f, u0 - t, y + h + t, 0.012)], n, frame);
  } else {
    slab(k.trim, f, u0 - t, u0, y, y + h, 0, 0.07, frame, back + 'yY');
    slab(k.trim, f, u1, u1 + t, y, y + h, 0, 0.07, frame, back + 'yY');
    slab(k.trim, f, u0 - t, u1 + t, y + h, y + h + t * 1.3, 0, 0.09, frame, back);
  }
  slab(k.trim, f, u0 - t * 1.6, u1 + t * 1.6, y - t, y, 0, 0.13, frame, back);
  if (shutter) for (const s of [u0 - t - 0.4, u1 + t]) slab(k.trim, f, s, s + 0.4, y - 0.04, y + h + 0.04, 0, 0.05, shutter, back);
}

/** The stretches of 0 to 1 where `open` holds, tried in twelve steps. */
function runs(open: (t: number) => boolean): [number, number][] {
  const out: [number, number][] = [], n = 12; let from = -1;
  for (let i = 0; i <= n; i++) { const ok = i < n && open((i + 0.5) / n); if (ok && from < 0) from = i; if (!ok && from >= 0) { out.push([from / n, i / n]); from = -1; } }
  return out;
}

/**
 * A roof with its overhangs and trim. `buried` says whether a spot on it lies under another wing.
 * Overhangs are left out there, or their trim would hang on the front of the taller wall.
 */
function roofOf(k: Kit, w: Wing, wall: Batch, col: V3, wallCol: V3, over: number, fascia: V3, buried?: (x: number, y: number, z: number) => boolean) {
  const [x0, z0, x1, z1] = w.r, X = w.axis === 'x';
  const u0 = X ? x0 : z0, u1 = X ? x1 : z1, v0 = X ? z0 : x0, v1 = X ? z1 : x1;
  const p = (u: number, y: number, v: number): V3 => (X ? [u, y, v] : [v, y, u]);
  const half = (v1 - v0) / 2, vm = (v0 + v1) / 2, pitch = w.rise / half, drop = over * pitch, top = w.eave + w.rise, lip = 0.17;
  const slope = Math.hypot(half + over, w.rise + drop), ey = w.eave - drop, a0 = u0 - over, a1 = u1 + over;
  if (w.hip) {
    const inset = Math.min(half + over, (a1 - a0) / 2 - 0.05);
    for (const s of [-1, 1] as const) {
      const v = vm + s * (half + over), u = s < 0 ? a0 : a1;
      k.roof.face([p(a0, ey + lip, v), p(a1, ey + lip, v), p(a1 - inset, top + lip, vm), p(a0 + inset, top + lip, vm)], X ? [0, 1, s] : [s, 1, 0], col, [[a0, 0], [a1, 0], [a1 - inset, slope], [a0 + inset, slope]]);
      k.trim.face([p(a0, ey - 0.02, v), p(a1, ey - 0.02, v), p(a1, ey + lip, v), p(a0, ey + lip, v)], X ? [0, 0, s] : [s, 0, 0], fascia);
      k.roof.face([p(u, ey + lip, v0 - over), p(u, ey + lip, v1 + over), p(u - s * inset, top + lip, vm)], X ? [s, 1, 0] : [0, 1, s], col, [[v0 - over, 0], [v1 + over, 0], [vm, slope]]);
      k.trim.face([p(u, ey - 0.02, v0 - over), p(u, ey - 0.02, v1 + over), p(u, ey + lip, v1 + over), p(u, ey + lip, v0 - over)], X ? [s, 0, 0] : [0, 0, s], fascia);
    }
    k.trim.face([p(a0, ey - 0.02, v0 - over), p(a1, ey - 0.02, v0 - over), p(a1, ey - 0.02, v1 + over), p(a0, ey - 0.02, v1 + over)], [0, -1, 0], fascia); return;
  }
  // t runs up a slope, from the edge of the eave at 0 to the ridge at 1
  const yAt = (t: number) => ey + (top - ey) * t, vAt = (q: number, t: number) => vm + q * (half + over) * (1 - t), line = over / (half + over);
  const under = (u: number, y: number, v: number) => { if (!buried) return false; const [x, , z] = p(u, y, v); return buried(x, y, z); };
  const ends = [-1, 1].map((s) => [-1, 1].map((q) => { const u = s < 0 ? u0 + 0.1 : u1 - 0.1; return runs((t) => !under(u, yAt(t), vm + q * Math.min(half - 0.1, Math.abs(vAt(q, t) - vm)))); }));
  const sheet = (q: number, ua: number, ub: number, ta: number, tb: number) => {
    const va = vAt(q, ta), vb = vAt(q, tb), ya = yAt(ta), yb = yAt(tb);
    k.roof.face([p(ua, ya + lip, va), p(ub, ya + lip, va), p(ub, yb + lip, vb), p(ua, yb + lip, vb)], X ? [0, 1, q] : [q, 1, 0], col, [[ua, slope * ta], [ub, slope * ta], [ub, slope * tb], [ua, slope * tb]]);
    k.trim.face([p(ua, ya - 0.02, va), p(ub, ya - 0.02, va), p(ub, yb - 0.02, vb), p(ua, yb - 0.02, vb)], [0, -1, 0], fascia);
  };
  const gutter = (q: number, ua: number, ub: number) => { const v = vAt(q, 0); k.trim.face([p(ua, ey - 0.02, v), p(ub, ey - 0.02, v), p(ub, ey + lip, v), p(ua, ey + lip, v)], X ? [0, 0, q] : [q, 0, 0], fascia); };
  for (const [n, q] of [-1, 1].entries()) {
    const whole = (r: [number, number][]) => r.length === 1 && r[0]![0] === 0 && r[0]![1] === 1, eaves = runs((t) => !under(u0 + (u1 - u0) * t, ey, vm + q * (half - 0.1)));
    if (whole(eaves) && whole(ends[0]![n]!) && whole(ends[1]![n]!)) { sheet(q, a0, a1, 0, 1); gutter(q, a0, a1); }
    else {
      sheet(q, u0, u1, line, 1); for (const [a, b] of eaves) { const ua = u0 + (u1 - u0) * a, ub = u0 + (u1 - u0) * b; sheet(q, ua, ub, 0, line); gutter(q, ua, ub); }
      for (const [e, s] of [-1, 1].entries()) for (const [a, b] of ends[e]![n]!) { sheet(q, s < 0 ? a0 : u1, s < 0 ? u0 : a1, a, b); if (a === 0) gutter(q, s < 0 ? a0 : u1, s < 0 ? u0 : a1); }
    }
    for (const [e, s] of [-1, 1].entries()) { const u = s < 0 ? a0 : a1; for (const [a, b] of ends[e]![n]!) k.trim.face([p(u, yAt(a) - 0.02, vAt(q, a)), p(u, yAt(a) + lip, vAt(q, a)), p(u, yAt(b) + lip, vAt(q, b)), p(u, yAt(b) - 0.02, vAt(q, b))], X ? [s, 0, 0] : [0, 0, s], fascia); }
  }
  for (const s of [-1, 1] as const) { const u = s < 0 ? u0 : u1; wall.face([p(u, w.eave, v0), p(u, w.eave, v1), p(u, top, vm)], X ? [s, 0, 0] : [0, 0, s], wallCol); }
  const reach = (e: number) => ends[e]!.some((r) => r.at(-1)?.[1] === 1), c0 = reach(0) ? a0 : u0, c1 = reach(1) ? a1 : u1;
  k.roof.box(...(X ? [c0, top + lip - 0.03, vm - 0.14, c1, top + lip + 0.05, vm + 0.14] : [vm - 0.14, top + lip - 0.03, c0, vm + 0.14, top + lip + 0.05, c1]) as [number, number, number, number, number, number], col);
}

/** Notes where a detailed door goes. The flat one behind it is what you see from far away. */
function hang(doors: Prop[], b: Building, kind: string, u: number, y: number, v: number, w: number, c: V3) {
  const s = Math.sin(b.r), k = Math.cos(b.r), z = v + 0.055; doors.push({ kind, x: b.x + u * k + z * s, y, z: b.z - u * s + z * k, a: b.r, w, color: new THREE.Color(...c) });
}
const GARAGE = (w: number): [string, number] => (w > 3.9 ? ['garage_double', w / 4.88] : ['garage_single', w / 2.6]);

/** How high a wing's roof is over a spot inside it. */
function roofAt(w: Wing, x: number, z: number) { const X = w.axis === 'x', half = (X ? w.r[3] - w.r[1] : w.r[2] - w.r[0]) / 2, off = Math.abs(X ? z - (w.r[1] + w.r[3]) / 2 : x - (w.r[0] + w.r[2]) / 2); return w.hip ? w.eave : w.eave + w.rise * (1 - off / half); }

function house(k: Kit, b: Building, seed: number, older: boolean, lite: boolean, shrubs: Shrub[], doors: Prop[]) {
  const r = rng(seed), rects = b.w!, areas = rects.map((w) => (w[2] - w[0]) * (w[3] - w[1])), main = mainWing(b);
  const apt = b.k === 'm', two = apt || twoStory(b), floors = apt ? clamp(Math.round((b.h - 1.5) / 3), 2, 4) : two ? 2 : 1;
  const base = 0.4, storey = 2.75, eaveFull = base + floors * storey;
  // The county records what each house is built of. Where it doesn't say, guess from the neighborhood.
  const guess = r() < (apt ? 0.75 : two ? 0.18 : 0.42), mix = r() < (older ? 0.15 : 0.5), walls = b.f?.wall;
  const allBrick = walls ? walls === 'Masonry' : guess, half = !allBrick && (walls ? walls === 'Frame + Masonry' : mix);
  const siding = pick(r, SIDING), brick = pick(r, BRICK), roof = pick(r, ROOF), door = pick(r, DOOR);
  const frame = r() < 0.85 ? WHITE : CREAM, shutter = two && r() < 0.5 && !apt ? pick(r, SHUTTER) : undefined, hipHouse = apt ? r() < 0.6 : r() < (older ? 0.22 : 0.45);
  const over = apt ? 0.5 : 0.42, wallB = allBrick ? k.brick : k.wall, wallC = allBrick ? brick : siding;

  const list: Wing[] = rects.map((rc, i) => {
    const o = b.o?.[i]; if (o) { const eave = Math.max(2.75, o[0]), across = o[2] ? rc[2] - rc[0] : rc[3] - rc[1]; return { r: rc, eave, rise: Math.min(across * 0.46, Math.max(o[3] === 2 ? 0.2 : 0.5, o[1] - eave)), axis: o[2] ? 'z' : 'x', hip: o[3] === 1 }; }
    const w = rc[2] - rc[0], d = rc[3] - rc[1], low = i !== main && two && !apt && areas[i]! < areas[main]! * 0.5 && r() < 0.6;
    const eave = low ? base + storey : eaveFull, s = Math.min(w, d);
    // Lidar gives the height of the top of the roof, so aim the ridge at it.
    const rise = clamp((i === main ? b.h - eave : s * 0.3), s * 0.2, s * (older ? 0.46 : 0.36));
    let axis: Axis = w >= d ? 'x' : 'z';
    if (Math.abs(w - d) < 2.2) axis = i === main ? (older && r() < 0.5 ? 'z' : 'x') : rc[3] > rects[main]![3] + 0.3 ? 'z' : axis;
    return { r: rc, eave, rise, axis, hip: hipHouse && (i === main || r() < 0.5) };
  });

  const covered = (x: number, z: number, y: number, self: number) => list.some((o, j) => j !== self && y < o.eave && inside(o.r, x, z));
  const [dx, dz] = b.d ?? [0, 1e9], r2 = rng(seed + 1), face0 = rects.find((q) => Math.abs(q[3] - dz) < 0.1), byGarage = b.g && Math.abs(b.g[1] - dz) < 0.2 ? Math.abs(b.g[0] - dx) - b.g[2] / 2 : 9;
  // Which front door fits: the wide ones need clear wall on both sides
  const room = Math.min(byGarage, face0 ? Math.min(dx - face0[0], face0[2] - dx) : 0), dr = r2(), entry = two && !apt && !older && room > 1.6 && dr < 0.3 ? 'door_grand' : room > 1.3 && dr < 0.55 ? 'door_sidelight' : dr < 0.8 ? 'door_glazed' : 'door_simple', grand = entry === 'door_grand', clear = grand ? 1.95 : entry === 'door_sidelight' ? 1.6 : 1.35;
  list.forEach((w, i) => {
    for (const f of facesOf(w.r)) {
      const isFront = f.axis === 'x' && f.out > 0, n = nrm(f), split = half && isFront ? base + storey : 0;
      const wallPiece = (bt: Batch, y0: number, y1: number, c: V3) => bt.face([pt(f, f.a, y0, 0), pt(f, f.b, y0, 0), pt(f, f.b, y1, 0), pt(f, f.a, y1, 0)], n, c);
      k.trim.face([pt(f, f.a, -0.3, 0.03), pt(f, f.b, -0.3, 0.03), pt(f, f.b, base, 0.03), pt(f, f.a, base, 0.03)], n, STONE);
      if (split) { wallPiece(k.brick, base, Math.min(split, w.eave), brick); if (w.eave > split + 0.1) wallPiece(wallB, split, w.eave, wallC); }
      else wallPiece(wallB, base, w.eave, wallC);
      if (!allBrick) for (const u of [f.a, f.b]) {
        const s = u === f.a ? 1 : -1; slab(k.trim, f, Math.min(u, u + s * 0.13), Math.max(u, u + s * 0.13), Math.max(base, split), w.eave, 0, 0.03, frame, 'yY');
      }
      // Windows, evenly spaced, skipping doors, garage doors and anything another wing covers
      const len = f.b - f.a, side = !isFront && !(f.axis === 'x' && f.out < 0), gap = side ? 4.2 : 2.7, count = Math.floor((len - 0.8) / gap);
      const ww = apt ? 1.4 : older ? 0.95 : 1.05, wh = older ? 1.5 : 1.35;
      const nf = Math.max(1, Math.floor((w.eave - base + 0.3) / 2.5)), tall = nf > 1 ? clamp((w.eave - base) / nf, 2.3, 3) : storey, hasDoor = isFront && Math.abs(f.at - dz) < 0.2, lift = nf === 1 && !hasDoor && w.eave > 3.6 ? Math.min(1.5, w.eave - 3.3) : 0;
      for (let fl = 0; fl < nf; fl++) {
        const y = base + lift + fl * tall + (tall < 2.6 ? 0.72 : 0.85), big = fl === 0 && isFront && !apt && !older && r() < 0.6 ? Math.floor(r() * count) : -1;
        for (let c = 0; c < count; c++) {
          const u = f.a + (len * (c + 0.5)) / count, p = pt(f, u, 0, 0.4), wide = c === big && len / count > 2.6;
          if (covered(p[0], p[2], y + 1, i)) continue;
          if (side && r() < 0.3) continue;
          if (fl === 0 && isFront) {
            if (Math.abs(f.at - dz) < 0.2 && Math.abs(u - dx) < clear + (wide ? 0.6 : 0)) continue;
            if (b.g && Math.abs(f.at - b.g[1]) < 0.2 && Math.abs(u - b.g[0]) < b.g[2] / 2 + 0.8) continue;
          }
          windowOn(k, f, u, y, wide ? 2.2 : ww, wh, r(), frame, lite, wide || !isFront ? undefined : shutter);
        }
      }
      // Small window in the gable
      if (!w.hip && !lite && w.rise > 1.7 && ((w.axis === 'x') === (f.axis === 'z'))) {
        const p = pt(f, (f.a + f.b) / 2, 0, 0.4);
        if (!list.some((o, j) => j !== i && o.eave + o.rise > w.eave + 0.5 && inside(o.r, p[0], p[2]))) windowOn(k, f, (f.a + f.b) / 2, w.eave + 0.35, 0.65, Math.min(0.9, w.rise * 0.35), r(), frame, lite);
      }
    }
    roofOf(k, w, wallB, roof, wallC, over, frame, list.length > 1 ? (x, y, z) => list.some((o, j) => j !== i && inside(o.r, x, z) && y < roofAt(o, x, z) - 0.12) : undefined);
    if (!lite && w.rise > 0.5) {
      // Downspouts from the eaves at the front corners, and pipes and a vent on the back slope of the main roof
      if (w.axis === 'x') { const f = facesOf(w.r)[0]!; if (f.axis === 'x' && f.out > 0) for (const u of [f.a + 0.2, f.b - 0.28]) if (!covered(u, f.at + 0.3, 1, i)) slab(k.trim, f, u, u + 0.08, 0.12, w.eave - 0.05, 0.03, 0.1, frame, 'yY'); }
      if (i === main) {
        const [x0, z0, x1, z1] = w.r, X = w.axis === 'x', half = (X ? z1 - z0 : x1 - x0) / 2, long = X ? x1 - x0 : z1 - z0;
        for (const [t, v, s, h] of [[0.32, 0.45, 0.05, 0.4], [0.4, 0.7, 0.04, 0.3], [0.55, 0.22, 0.16, 0.2], [0.75, 0.22, 0.16, 0.2]] as const) {
          const along = (X ? x0 : z0) + long * t, side = -half * v, y = w.eave + w.rise * (1 - v) + 0.1, x = X ? along : (x0 + x1) / 2 + side, z = X ? (z0 + z1) / 2 + side : along;
          if (!list.some((o, j) => j !== i && inside(o.r, x, z))) k.trim.box(x - s, y - 0.15, z - s, x + s, y + h, z + s, s > 0.1 ? DARK : STONE, '');
        }
      }
    }
  });

  if (apt) {
    const f = facesOf(rects[main]!)[0]!, m = (f.a + f.b) / 2;
    slab(k.trim, f, m - 0.95, m + 0.95, base, base + 2.2, 0, 0.06, DARK); slab(k.trim, f, m - 1.6, m + 1.6, base + 2.5, base + 2.75, 0, 1.6, frame, '');
    slab(k.glow, f, m - 0.2, m + 0.2, base + 2.38, base + 2.5, 0.5, 0.9, WHITE, ''); slab(k.trim, f, m - 1.5, m + 1.5, -0.1, base, 0, 1.5, STONE);
    return;
  }

  // Front door, step and porch
  if (b.d) {
    const f: Face = { axis: 'x', at: dz, out: 1, a: dx - 1, b: dx + 1 }, front = rects.find((q) => Math.abs(q[3] - dz) < 0.1) ?? rects[main]!;
    slab(k.trim, f, dx - 0.62, dx + 0.62, base, base + 2.28, 0, 0.05, frame, 'yz'); slab(k.trim, f, dx - 0.47, dx + 0.47, base, base + 2.1, 0, 0.06, door, 'yz'); hang(doors, b, entry, dx, base, dz, 1, door);
    for (const [a, c] of [[0.35, 0.95], [1.12, 1.92]] as const) for (const s of [-0.21, 0.21]) slab(k.trim, f, dx + s - 0.14, dx + s + 0.14, base + a, base + c, 0, 0.065, door, 'yz');
    slab(k.metal(), f, dx + 0.34, dx + 0.4, base + 0.98, base + 1.06, 0, 0.07, rgb('#c9a24a'), 'z');
    slab(k.glow, f, dx + 0.75, dx + 0.87, base + 1.75, base + 2.0, 0, 0.12, WHITE, 'z');
    const roofed = r() < (older ? 0.62 : 0.3), porch = roofed && !grand, w0 = porch ? Math.max(front[0] + 0.1, dx - 3.2) : dx - 1, limit = b.g && Math.abs(b.g[1] - dz) < 0.2 ? (b.g[0] > dx ? b.g[0] - b.g[2] / 2 - 0.3 : front[2] - 0.1) : front[2] - 0.1;
    const low = b.g && Math.abs(b.g[1] - dz) < 0.2 && b.g[0] < dx ? Math.max(w0, b.g[0] + b.g[2] / 2 + 0.3) : w0, w1 = porch ? Math.min(limit, dx + 3.2) : dx + 1, dep = porch ? 1.9 : 1.15;
    if (w1 - low > 1.6) {
      slab(k.trim, f, low, w1, -0.1, base - 0.04, 0, dep, STONE);
      slab(k.trim, f, dx - 0.7, dx + 0.7, -0.1, base * 0.5, dep, dep + 0.34, STONE);
      if (porch) {
        const y = base + 2.45; slab(k.trim, f, low - 0.1, w1 + 0.1, y, y + 0.24, dep - 0.28, dep, frame, '');
        const n = Math.max(2, Math.round((w1 - low) / 2.2) + 1);
        for (let i = 0; i < n; i++) { const u = low + 0.1 + ((w1 - low - 0.2) * i) / (n - 1); slab(k.trim, f, u - 0.08, u + 0.08, base - 0.04, y, dep - 0.22, dep - 0.06, frame, 'yY'); }
        const o = 0.25, a = pt(f, low - o, y + 0.24, dep + o), c = pt(f, w1 + o, y + 0.24, dep + o), e = pt(f, w1 + o, y + 0.24 + 0.75, 0), g = pt(f, low - o, y + 0.24 + 0.75, 0);
        k.roof.face([a, c, e, g], [0, 1, 0.5], roof, [[a[0], 0], [c[0], 0], [c[0], 2.3], [a[0], 2.3]]);
        k.trim.face([a, c, [c[0], y + 0.1, c[2]], [a[0], y + 0.1, a[2]]], [0, 0, 1], frame);
        for (const s of [0, 1]) k.trim.face([s ? c : a, s ? e : g, pt(f, s ? w1 + o : low - o, y + 0.1, 0), pt(f, s ? w1 + o : low - o, y + 0.1, dep + o)], [s ? 1 : -1, 0, 0], frame);
        k.trim.face([pt(f, low - o, y + 0.1, 0), pt(f, w1 + o, y + 0.1, 0), pt(f, w1 + o, y + 0.1, dep + o), pt(f, low - o, y + 0.1, dep + o)], [0, -1, 0], frame);
      } else if (r() < 0.6 && !grand) slab(k.trim, f, dx - 0.95, dx + 0.95, base + 2.4, base + 2.56, 0, 0.95, frame, '');
    }
    // Planting along the front of the house
    for (const q of rects) if (q[3] > dz - 3.4) for (let u = q[0] + 0.7; u < q[2] - 0.5; u += 1.05 + r() * 0.5) {
      const clearDoor = Math.abs(q[3] - dz) < 0.2 ? u < low - 0.6 || u > w1 + 0.6 : true, clearGarage = !b.g || Math.abs(q[3] - b.g[1]) > 0.2 || Math.abs(u - b.g[0]) > b.g[2] / 2 + 0.6;
      if (!clearDoor || !clearGarage || r() < 0.18 || list.some((o) => o.r !== q && inside(o.r, u, q[3] + 0.8, 0.3))) continue;
      const c = Math.cos(b.r), s = Math.sin(b.r), z = q[3] + 0.75;
      shrubs.push([b.x + u * c + z * s, b.z - u * s + z * c, 0.6 + r() * 0.5, r() < 0.28 ? 1 + Math.floor(r() * 3) : 0]);
    }
  }
  if (b.g) { const gc = r(), c = gc < 0.62 ? WHITE : gc < 0.8 ? CREAM : gc < 0.92 ? TAN : DARK, [kind, w] = GARAGE(b.g[2]); garageDoor(k, { axis: 'x', at: b.g[1], out: 1, a: 0, b: 0 }, b.g[0], b.g[2], c, frame, 0.02); hang(doors, b, kind, b.g[0], 0.02, b.g[1], w, c); }
  if (r() < 0.5) {
    const m = list[main]!, x = m.r[0] + (m.r[2] - m.r[0]) * (r() < 0.5 ? 0.2 : 0.8), z = (m.r[1] + m.r[3]) / 2 - 0.8, top = m.eave + m.rise + 0.9;
    k.brick.box(x - 0.45, m.eave, z - 0.4, x + 0.45, top, z + 0.4, brick); k.trim.box(x - 0.52, top, z - 0.47, x + 0.52, top + 0.12, z + 0.47, STONE, '');
  }
}

function garageDoor(k: Kit, f: Face, u: number, w: number, col: V3, frame: V3, y0: number) {
  const h = 2.25, a = u - w / 2, z = 'yz';
  slab(k.trim, f, a - 0.12, a + w + 0.12, y0, y0 + h + 0.14, 0, 0.04, frame, z);
  for (let i = 0; i < 4; i++) slab(k.trim, f, a, a + w, y0 + (i * h) / 4 + 0.015, y0 + ((i + 1) * h) / 4 - 0.015, 0, 0.06, col, z);
  const n = Math.max(2, Math.round(w / 0.75)); for (let i = 0; i < n; i++) slab(k.trim, f, a + (w * (i + 0.18)) / n, a + (w * (i + 0.82)) / n, y0 + h * 0.8, y0 + h * 0.93, 0, 0.065, DARK, z);
}

function garage(k: Kit, b: Building, seed: number, doors: Prop[]) {
  const r = rng(seed), q = b.w![0]!, w = q[2] - q[0], c = pick(r, SIDING), axis: Axis = r() < 0.6 ? 'z' : 'x', d = q[3] - q[1];
  for (const f of facesOf(q)) k.wall.face([pt(f, f.a, -0.2, 0), pt(f, f.b, -0.2, 0), pt(f, f.b, 2.6, 0), pt(f, f.a, 2.6, 0)], nrm(f), c);
  const s = axis === 'z' ? w : d;
  const o = b.o?.[0]; roofOf(k, { r: q, eave: 2.6, rise: o ? clamp(o[1] - o[0], 0.3, s * 0.5) : s * 0.24, axis: o ? (o[2] ? 'z' : 'x') : axis, hip: o ? o[3] === 1 : false }, k.wall, pick(r, ROOF), c, 0.3, WHITE);
  if (w > 2.8) { const f = facesOf(q)[0]!, gw = Math.min(w - 0.7, 4.9), [kind, sc] = GARAGE(gw), u = (q[0] + q[2]) / 2; garageDoor(k, f, u, gw, WHITE, WHITE, 0.02); if (f.axis === 'x' && f.out > 0) hang(doors, b, kind, u, 0.02, f.at, sc, WHITE); }
}

function church(k: Kit, b: Building, seed: number) {
  const r = rng(seed), col = pick(r, BRICK), rects = b.w!;
  rects.forEach((q, i) => {
    const w = q[2] - q[0], d = q[3] - q[1], s = Math.min(w, d), eave = clamp(b.h * 0.55, 4, 8), axis: Axis = w > d ? 'x' : 'z';
    for (const f of facesOf(q)) {
      k.brick.face([pt(f, f.a, -0.3, 0), pt(f, f.b, -0.3, 0), pt(f, f.b, eave, 0), pt(f, f.a, eave, 0)], nrm(f), col);
      const n = Math.floor((f.b - f.a) / 3.6); for (let c = 0; c < n; c++) windowOn(k, f, f.a + ((f.b - f.a) * (c + 0.5)) / n, 1.3, 1.1, eave - 2.2, r(), CREAM, true);
    }
    roofOf(k, { r: q, eave, rise: clamp(s * 0.4, 1.5, 7), axis, hip: false }, k.brick, ROOF[1]!, col, 0.4, CREAM);
    if (i === 0) {
      const x = (q[0] + q[2]) / 2, z = q[3] - 2, y = eave + 5; k.brick.box(x - 2, 0, z - 2, x + 2, y, z + 2, col);
      for (const [p, t] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]] as const)
        k.roof.face([[x + p[0] * 2.3, y, z + p[1] * 2.3], [x + t[0] * 2.3, y, z + t[1] * 2.3], [x, y + 8, z]], [p[0] + t[0], 0.4, p[1] + t[1]], ROOF[1]!);
    }
  });
}

/** Shops, schools, offices: the real outline pulled straight up, with a parapet and rows of windows. */
function block(k: Kit, b: Building, seed: number, lite: boolean) {
  const r = rng(seed), p = b.p!, n = p.length / 2, h = Math.max(3.4, b.h), shed = b.a > 2600 && h < 14, brickish = r() < 0.7;
  const bt = brickish ? k.brick : k.wall, col = brickish ? pick(r, BRICK) : pick(r, SIDING), cap = 0.9;
  const X = (i: number) => p[(i % n) * 2]! / 100, Z = (i: number) => p[(i % n) * 2 + 1]! / 100;
  let area = 0; for (let i = 0; i < n; i++) area += X(i) * Z(i + 1) - X(i + 1) * Z(i);
  const shape = Array.from({ length: n }, (_, i) => new THREE.Vector2(X(i), Z(i)));
  for (const t of THREE.ShapeUtils.triangulateShape(shape, [])) k.trim.face(t.map((i) => [X(i!), h, Z(i!)] as V3), [0, 1, 0], rgb('#8f8d88'));
  const floors = clamp(Math.floor(h / 3.5), 1, 12), fh = h / floors, rr = b.r;
  for (let i = 0; i < n; i++) {
    const x0 = X(i), z0 = Z(i), x1 = X(i + 1), z1 = Z(i + 1), L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.1) continue;
    const ang = Math.atan2(z1 - z0, x1 - x0), sgn = area > 0 ? 1 : -1, ox = (Math.sin(ang) * sgn), oz = -Math.cos(ang) * sgn;
    bt.face([[x0, -0.3, z0], [x1, -0.3, z1], [x1, h + cap, z1], [x0, h + cap, z0]], [ox, 0, oz], col, [[0, 0], [L, 0], [L, h], [0, h]]);
    bt.face([[x0, h, z0], [x1, h, z1], [x1, h + cap, z1], [x0, h + cap, z0]], [-ox, 0, -oz], col, [[0, 0], [L, 0], [L, cap], [0, cap]]);
    // Rotate a temporary frame so this edge runs along local x and faces +z.
    const e = Math.atan2(ox, oz), all = [k.wall, k.brick, k.trim, k.glass, k.glow];
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, wx = b.x + mx * Math.cos(rr) + mz * Math.sin(rr), wz = b.z - mx * Math.sin(rr) + mz * Math.cos(rr);
    all.forEach((q) => q.frame(wx, wz, rr + e));
    const f: Face = { axis: 'x', at: 0, out: 1, a: -L / 2, b: L / 2 };
    slab(k.trim, f, -L / 2, L / 2, h + cap - 0.12, h + cap + 0.06, -0.35, 0.12, CREAM, '');
    if (L > 3) for (let fl = 0; fl < (shed ? 1 : floors); fl++) {
      const shop = fl === 0 && !shed, step = shop ? 3.6 : shed ? 9 : 3.1, c = Math.floor(L / step);
      for (let j = 0; j < c; j++) {
        const u = -L / 2 + (L * (j + 0.5)) / c, w = shop ? Math.min(2.8, L / c - 0.6) : 1.7, wh = shop ? Math.min(2.4, fh - 1) : Math.min(1.7, fh - 1.3), y = fl * fh + (shop ? 0.45 : 1);
        windowOn(k, f, u, y, w, wh, r(), DARK, lite || L > 60);
        if (shop && r() < 0.16 && L < 40) slab(k.trim, f, u - w / 2 - 0.1, u + w / 2 + 0.1, y + wh + 0.1, y + wh + 0.35, 0, 1.1, pick(r, SHUTTER), '');
      }
    }
    all.forEach((q) => q.frame(b.x, b.z, b.r));
  }
  if (b.a > 300) for (let i = 0; i < Math.min(8, b.a / 350); i++) {
    const t = r() * n, j = Math.floor(t), x = X(j) * 0.45 * r(), z = Z(j) * 0.45 * r(); k.trim.box(x - 1.1, h, z - 0.8, x + 1.1, h + 1.2, z + 0.8, rgb('#b9bcbd'));
  }
}

export interface Houses { group: THREE.Group; shrubs: Shrub[]; doors: Prop[] }

export function buildHouses(list: Building[], half: number, m: Materials, q: Quality, older: boolean, seedBase: number): Houses {
  const group = new THREE.Group(), shrubs: Shrub[] = [], doors: Prop[] = [], N = 4, cells: (Kit | undefined)[] = [];
  const kit = (): Kit => {
    const k: Kit = { wall: new Batch(1.2), brick: new Batch(1.2), roof: new Batch(2), trim: new Batch(1), glass: new Batch(1, 'aWin'), glow: new Batch(1), metal() { return k.trim; } };
    return k;
  };
  const cellOf = (v: number) => clamp(Math.floor(((v + half) / (2 * half)) * N), 0, N - 1);
  list.forEach((b, i) => {
    const c = cellOf(b.x) * N + cellOf(b.z), k = (cells[c] ??= kit());
    for (const t of [k.wall, k.brick, k.roof, k.trim, k.glass, k.glow]) t.frame(b.x, b.z, b.r);
    const seed = seedBase + i * 7919;
    if (b.k === 'h' || b.k === 'm') house(k, b, seed, older, q.mobile, shrubs, doors);
    else if (b.k === 'g') garage(k, b, seed, doors);
    else if (b.k === 'c') church(k, b, seed);
    else block(k, b, seed, q.mobile);
  });
  for (const k of cells) if (k) for (const [batch, mat] of [[k.wall, m.wall], [k.brick, m.brick], [k.roof, m.roof], [k.trim, m.trim], [k.glass, m.glass], [k.glow, m.glow]] as const) {
    if (batch.empty) continue;
    const mesh = new THREE.Mesh(batch.geometry(), mat); mesh.castShadow = batch !== k.glass && batch !== k.glow; mesh.receiveShadow = true; group.add(mesh);
  }
  return { group, shrubs, doors };
}
