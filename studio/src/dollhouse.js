// A home for sale, opened up: the roof lifts, the upper floor lifts, and the rooms show underneath.
// Rooms are laid out by rule inside the real outline, so every plan is a sample.
import { Group, Mesh } from 'three';
import { Mesh3, col, rng, shade, twoFloors } from './mesh.js';
import { solid } from './model.js';

const OAK = col('#d9a873'), TILE = col('#e3eaec'), RUGS = ['#e8452c', '#2c6fa8', '#ffc93c', '#3f7d5c'].map(col), INNER = col('#fffdf8'), OUTER = col('#fbfaf7'), CUT = col('#33475b'), LINEN = col('#ffffff'), WOOD = col('#a8733f'), GREY = col('#c3ccd3'), STEEL = col('#aebac4'), GLASS = col('#a7d3ee'), LEAF = col('#5b9a4a'), CLAY = col('#d9785a'), DARK = col('#33475b');
const H = 2.65, T = 0.16;

/** Splits a rectangle into rooms until each is close to the wanted size. */
function split(q, want, R, walls) {
  const w = q[2] - q[0], d = q[3] - q[1]; if (w * d < want * 1.5 || Math.max(w, d) < 5.4) return [q];
  const X = w > d * 0.95, t = 0.42 + R() * 0.16, len = X ? w : d, at = (X ? q[0] : q[1]) + Math.min(len - 2.5, Math.max(2.5, len * t));
  walls.push(X ? [at, q[1], at, q[3]] : [q[0], at, q[2], at]);
  return X ? [...split([q[0], q[1], at, q[3]], want, R, walls), ...split([at, q[1], q[2], q[3]], want, R, walls)] : [...split([q[0], q[1], q[2], at], want, R, walls), ...split([q[0], at, q[2], q[3]], want, R, walls)];
}

/** Rooms for one home: { floors: [{ rooms: [[name, x0, z0, x1, z1]], walls }], tall, outline } */
export function plan(b, home) {
  const rects = b[5], R = rng(b[0] + home.price), g = b[6], door = b[7] ?? [0, 99], area = rects.map((q) => (q[2] - q[0]) * (q[3] - q[1])), tall = twoFloors(rects, b[4], b[8]), floors = [];
  // The largest wing carries the plan; other wings add one room each where they stick out
  const main = rects[area.indexOf(Math.max(...area))], wings = [];
  for (const q of rects) {
    if (q === main) continue;
    for (const p of [[q[0], main[3], q[2], q[3]], [q[0], q[1], q[2], main[1]], [q[0], Math.max(q[1], main[1]), main[0], Math.min(q[3], main[3])], [main[2], Math.max(q[1], main[1]), q[2], Math.min(q[3], main[3])]]) if (p[2] - p[0] > 1.4 && p[3] - p[1] > 1.4 && !wings.some((o) => o[0] < p[2] - 0.2 && p[0] < o[2] - 0.2 && o[1] < p[3] - 0.2 && p[1] < o[3] - 0.2)) wings.push(p);
  }
  for (let f = 0; f < (tall ? 2 : 1); f++) {
    const walls = [], garage = []; let rest = [main];
    if (!f && g) {
      const home2 = [main, ...wings].find((q) => Math.abs(q[3] - g[1]) < 0.3 && g[0] > q[0] - 0.3 && g[0] < q[2] + 0.3) ?? main, deep = Math.min(6.2, home2[3] - home2[1]);
      let a = Math.max(home2[0], g[0] - g[2] / 2 - 0.4), c = Math.min(home2[2], g[0] + g[2] / 2 + 0.4); if (a - home2[0] < 2.2) a = home2[0]; if (home2[2] - c < 2.2) c = home2[2];
      const z = home2[3] - deep < home2[1] + 1.8 ? home2[1] : home2[3] - deep; garage.push([a, z, c, home2[3]]);
      if (home2 === main) { rest = [[main[0], main[1], a, main[3]], [c, main[1], main[2], main[3]], [a, main[1], c, z]].filter((q) => q[2] - q[0] > 1.6 && q[3] - q[1] > 1.6); if (a > main[0]) walls.push([a, main[1], a, main[3]]); if (c < main[2]) walls.push([c, main[1], c, main[3]]); if (z > main[1]) walls.push([a, z, c, z]); }
      else wings.splice(wings.indexOf(home2), 1);
    }
    const size = (q) => (q[2] - q[0]) * (q[3] - q[1]), baths = tall ? (f ? Math.max(1, Math.ceil(home.baths) - 1) : 1) : Math.min(2, Math.max(1, Math.floor(home.baths))), rooms0 = tall ? (f ? home.beds + baths : 5) : home.beds + baths + 2, want = Math.max(8, rest.reduce((t, q) => t + size(q), 0) / Math.max(2, rooms0 - wings.length)), cells = rest.flatMap((q) => split(q, want * 0.92, R, walls)).concat(wings), left = [...cells].sort((a, c) => size(c) - size(a)), take = (score) => { left.sort((a, c) => score(c) - score(a)); return left.shift(); }, rooms = garage.map((q) => ['Garage', ...q]);
    const add = (name, q) => q && rooms.push([name, ...q]);
    if (!f) { add('Living room', take((q) => size(q) + (door[0] > q[0] - 0.5 && door[0] < q[2] + 0.5 && Math.abs(q[3] - door[1]) < 1 ? 14 : 0))); add('Kitchen', take((q) => size(q) - (q[1] - main[1]) * 1.5)); }
    for (let i = 0; i < baths; i++) if (left.length > (f || !tall ? 1 : 0)) add('Bath', take((q) => -size(q)));
    if (!f && tall) { left.sort((a, c) => size(c) - size(a)); ['Dining room', 'Den', 'Laundry', 'Mudroom', 'Pantry', 'Closet', 'Closet', 'Closet'].forEach((n) => left.length && add(n, left.shift())); }
    if (!f && !tall && left.length > home.beds) add('Dining room', take(size));
    left.sort((a, c) => size(c) - size(a)).forEach((q, i) => add(i >= home.beds ? (size(q) < 7 || i > home.beds ? 'Closet' : 'Study') : i ? 'Bedroom' : 'Main bedroom', q));
    floors.push({ rooms, walls });
  }
  return { floors, tall, main, rects };
}

/** Pieces of furniture, drawn against the room's back wall. */
function furnish(m, [name, x0, z0, x1, z1], y, R) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, box = (a, b, c, e, f, g, k) => m.box(a, y + b, c, e, y + f, g, k), rug = RUGS[Math.floor(R() * RUGS.length)];
  const plant = (x, z) => { box(x - 0.17, 0, z - 0.17, x + 0.17, 0.38, z + 0.17, CLAY); box(x - 0.28, 0.38, z - 0.28, x + 0.28, 1.15, z + 0.28, LEAF); };
  if (/oom$/.test(name) && /edroom/.test(name)) {
    const bw = name === 'Main bedroom' ? 0.95 : 0.65; box(cx - bw - 0.5, 0.01, z0 + 0.9, cx + bw + 0.5, 0.04, Math.min(z1 - 0.3, z0 + 2.9), rug); box(cx - bw, 0, z0 + 0.12, cx + bw, 1.05, z0 + 0.24, WOOD); box(cx - bw, 0.12, z0 + 0.24, cx + bw, 0.5, z0 + 2.2, LINEN); box(cx - bw - 0.02, 0.4, z0 + 1, cx + bw + 0.02, 0.56, z0 + 2.22, shade(rug, 1.05));
    for (const s of [-1, 1]) { box(cx + s * bw * 0.5 - 0.3, 0.5, z0 + 0.3, cx + s * bw * 0.5 + 0.3, 0.64, z0 + 0.7, GREY); if (w > bw * 2 + 1.4) box(cx + s * (bw + 0.32) - 0.22, 0, z0 + 0.2, cx + s * (bw + 0.32) + 0.22, 0.5, z0 + 0.62, WOOD); }
    if (d > 3.4) box(x0 + 0.12, 0, z1 - 1.5, x0 + 0.65, 1, z1 - 0.3, WOOD);
  } else if (name === 'Living room') {
    box(cx - 1.5, 0.01, cz - 1, cx + 1.5, 0.04, cz + 1, rug); box(cx - 1.15, 0, z0 + 0.35, cx + 1.15, 0.42, z0 + 1.2, STEEL); box(cx - 1.15, 0.42, z0 + 0.35, cx + 1.15, 0.85, z0 + 0.6, STEEL); for (const s of [-1, 1]) box(cx + s * 1.25 - 0.13, 0, z0 + 0.35, cx + s * 1.25 + 0.13, 0.62, z0 + 1.2, shade(STEEL, 0.92));
    box(cx - 0.55, 0.3, cz - 0.3, cx + 0.55, 0.4, cz + 0.3, WOOD); box(cx + 1.2, 0, cz + 0.35, cx + 1.95, 0.42, cz + 1.1, CLAY); box(cx + 1.2, 0.42, cz + 0.95, cx + 1.95, 0.85, cz + 1.12, CLAY); plant(x0 + 0.5, z0 + 0.5);
  } else if (name === 'Kitchen') {
    box(x0 + 0.1, 0, z0 + 0.1, x1 - 0.1, 0.9, z0 + 0.72, LINEN); box(x0 + 0.08, 0.9, z0 + 0.1, x1 - 0.1, 0.96, z0 + 0.75, DARK); box(x0 + 0.1, 0, z0 + 0.1, x0 + 0.85, 1.8, z0 + 0.8, STEEL); box(cx - 0.35, 0.96, z0 + 0.15, cx + 0.35, 0.98, z0 + 0.65, STEEL);
    if (d > 2.9) { const l = Math.min(1.1, w / 2 - 0.7); box(cx - l, 0, z0 + 1.75, cx + l, 0.9, z0 + 2.5, col('#5f86a3')); box(cx - l - 0.06, 0.9, z0 + 1.7, cx + l + 0.06, 0.96, z0 + 2.62, LINEN); for (const o of [-0.6, 0, 0.6]) if (Math.abs(o) < l) box(cx + o - 0.16, 0, z0 + 2.75, cx + o + 0.16, 0.62, z0 + 3.05, WOOD); }
  } else if (name === 'Dining room') { box(cx - 0.9, 0.68, cz - 0.45, cx + 0.9, 0.76, cz + 0.45, WOOD); box(cx - 0.2, 0, cz - 0.2, cx + 0.2, 0.68, cz + 0.2, WOOD); for (const u of [-0.5, 0.5]) for (const s of [-1, 1]) { box(cx + u - 0.2, 0, cz + s * 0.75 - 0.2, cx + u + 0.2, 0.45, cz + s * 0.75 + 0.2, DARK); box(cx + u - 0.2, 0.45, cz + s * 0.93 - 0.03, cx + u + 0.2, 0.9, cz + s * 0.93 + 0.03, DARK); } plant(x1 - 0.5, z0 + 0.5); }
  else if (name === 'Bath') { box(x0 + 0.12, 0, z0 + 0.12, x0 + 0.85, 0.55, z0 + Math.min(1.7, d - 0.2), LINEN); box(x0 + 0.22, 0.5, z0 + 0.24, x0 + 0.75, 0.56, z0 + Math.min(1.58, d - 0.32), GLASS); box(x1 - 0.65, 0, z0 + 0.12, x1 - 0.2, 0.85, z0 + 0.6, WOOD); box(x1 - 0.62, 0, z1 - 0.9, x1 - 0.2, 0.42, z1 - 0.35, LINEN); }
  else if (name === 'Garage') { if (w > 2.6 && d > 4.6) { box(cx - 0.9, 0.3, cz - 2.1, cx + 0.9, 0.85, cz + 2.1, col('#e8452c')); box(cx - 0.8, 0.85, cz - 1.3, cx + 0.8, 1.4, cz + 1, shade(GLASS, 0.6)); } }
  else if (name === 'Closet' || name === 'Pantry' || name === 'Laundry' || name === 'Mudroom') box(x0 + 0.12, 0, z0 + 0.12, x1 - 0.12, 1.5, z0 + 0.6, name === 'Laundry' ? LINEN : WOOD);
  else { box(cx - 0.75, 0.68, z0 + 0.2, cx + 0.75, 0.75, z0 + 0.85, WOOD); box(cx - 0.7, 0, z0 + 0.25, cx - 0.62, 0.68, z0 + 0.8, WOOD); box(cx + 0.62, 0, z0 + 0.25, cx + 0.7, 0.68, z0 + 0.8, WOOD); box(cx - 0.25, 0, z0 + 1, cx + 0.25, 0.5, z0 + 1.45, DARK); box(x1 - 0.45, 0, z0 + 1, x1 - 0.12, 1.7, z1 - 0.3, LINEN); }
}

export function dollhouse(b, home, mat, depth) {
  const P = plan(b, home), R = rng(b[0] + 3), g = b[6], door = b[7], roofC = col('#e8452c'), whole = new Group(); whole.position.set(b[1], 0, b[2]); whole.rotation.y = b[3];
  const wrap = (m) => { const o = new Mesh(solid(m.build()), mat); o.customDepthMaterial = depth; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; whole.add(o); return o; };
  const within = (x, z, me) => P.rects.some((q) => q !== me && x > q[0] + 0.05 && x < q[2] - 0.05 && z > q[1] + 0.05 && z < q[3] - 0.05);
  const floors = P.floors.map((f, n) => {
    const m = new Mesh3(), y = 0.12; m.info = [0, 0, -2, 0];
    for (const q of P.rects) m.box(q[0], n ? -0.18 : 0, q[1], q[2], y - 0.02, q[3], n ? OUTER : GREY, n ? '' : 'y');
    for (const r of f.rooms) { m.box(r[1], 0, r[2], r[3], y, r[4], /Bath|Laundry|Mud/.test(r[0]) ? TILE : r[0] === 'Garage' ? GREY : shade(OAK, 0.93 + R() * 0.12), 'yxXzZ'); furnish(m, r, y, R); }
    const inner = (x0, z0, x1, z1) => { m.box(x0, y, z0, x1, y + H, z1, INNER, 'yY'); m.face([[x0, y + H, z0], [x1, y + H, z0], [x1, y + H, z1], [x0, y + H, z1]], [0, 1, 0], CUT); };
    for (const [x0, z0, x1, z1] of f.walls) { const X = z0 === z1, a = X ? x0 : z0, c = X ? x1 : z1, gap = a + (c - a) * (0.3 + R() * 0.4), t = 0.06; for (const [p, q] of [[a, gap - 0.48], [gap + 0.48, c]]) if (q - p > 0.1) X ? inner(p, z0 - t, q, z0 + t) : inner(x0 - t, p, x0 + t, q); }
    // Outside walls, with real openings for windows and doors
    for (const q of P.rects) for (const [ax, at, dir, a, c] of [[0, q[3], 1, q[0], q[2]], [0, q[1], -1, q[0], q[2]], [1, q[2], 1, q[1], q[3]], [1, q[0], -1, q[1], q[3]]]) {
      const cuts = [], front = !ax && dir > 0, count = Math.floor((c - a - 0.6) / 2.9);
      if (!n && front && g && Math.abs(g[1] - at) < 0.3) cuts.push([g[0] - g[2] / 2, g[0] + g[2] / 2, 0, 2.2, 'garage']);
      if (!n && front && door && Math.abs(door[1] - at) < 0.3) cuts.push([door[0] - 0.5, door[0] + 0.5, 0, 2.2, 'door']);
      for (let j = 0; j < count; j++) { const u = a + ((c - a) * (j + 0.5)) / count, k = front ? 0.85 : 0.6; if (!cuts.some((o) => u + k > o[0] - 0.3 && u - k < o[1] + 0.3)) cuts.push([u - k, u + k, 0.85, 2.15, 'glass']); }
      const steps = [a, c, ...cuts.flatMap((o) => [o[0], o[1]])].sort((x, z) => x - z), piece = (u0, u1, y0, y1, color, t0 = 0, t1 = T, cap) => { if (u1 - u0 < 0.02) return; const lo = Math.min(at - dir * t0, at - dir * t1), hi = Math.max(at - dir * t0, at - dir * t1), B = ax ? [lo, y + y0, u0, hi, y + y1, u1] : [u0, y + y0, lo, u1, y + y1, hi]; m.box(...B, color, 'y'); if (cap) m.face([[B[0], B[4] + 0.004, B[2]], [B[3], B[4] + 0.004, B[2]], [B[3], B[4] + 0.004, B[5]], [B[0], B[4] + 0.004, B[5]]], [0, 1, 0], CUT); };
      for (let i = 0; i < steps.length - 1; i++) {
        const u0 = steps[i], u1 = steps[i + 1], mid = (u0 + u1) / 2, cut = cuts.find((o) => mid > o[0] && mid < o[1]), p = ax ? [at - dir * 0.3, mid] : [mid, at - dir * 0.3], po = ax ? [at + dir * 0.2, mid] : [mid, at + dir * 0.2];
        if (within(po[0], po[1], q) || (within(p[0], p[1], q) && within(po[0], po[1], q))) continue;
        if (!cut) { piece(u0, u1, 0, H, OUTER, 0, T, true); continue; }
        piece(u0, u1, cut[3], H, OUTER, 0, T, true); if (cut[2]) piece(u0, u1, 0, cut[2], OUTER);
        if (cut[4] === 'glass') { m.info = [0, 0, -2, 0.7]; piece(u0, u1, cut[2], cut[3], GLASS, 0.05, 0.09); m.info = [0, 0, -2, 0]; piece(mid - 0.03, mid + 0.03, cut[2], cut[3], LINEN, 0.02, 0.11); }
        else piece(u0, u1, 0, cut[3], cut[4] === 'door' ? col('#1f4e79') : shade(LINEN, 0.95), 0.02, 0.1);
      }
    }
    return wrap(m);
  });
  const m = new Mesh3(); m.info = [0, 0, -2, 0]; const eave = 0.12 + P.floors.length * (H + 0.18);
  P.rects.forEach((q, i) => { const o = b[8]?.[i], s = Math.min(q[2] - q[0], q[3] - q[1]); m.roof(q, 0.02, o ? Math.max(o[3] === 2 ? 0.25 : 0.5, o[1] - o[0]) : q === P.main ? Math.max(s * 0.26, Math.min(s * 0.42, b[4] - eave)) : s * 0.3, o?.[3] === 1, roofC, col('#ffffff'), 0.45, undefined, undefined, o ? o[2] : undefined); m.box(q[0], -0.12, q[1], q[2], 0.02, q[3], LINEN, ''); });
  const roof = wrap(m);
  /** 0 is a closed house, 1 is fully opened. */
  const spread = (t) => { floors.slice(1).forEach((f) => { f.position.x = t * (Math.max(...P.rects.map((q) => q[2])) - Math.min(...P.rects.map((q) => q[0])) + 1.5); }); };
  const open = (t) => { const up = (k) => k * k * (3 - 2 * k), n = floors.length; floors.forEach((f, i) => { f.position.y = i * (H + 0.18 + 7.5 * up(Math.max(0, Math.min(1, t * 1.6 - 0.6)))); }); roof.position.y = eave + (n > 1 ? 15 : 11) * up(Math.min(1, t * 1.25)); };
  open(0); return { group: whole, open, spread, wide: Math.max(...P.rects.map((q) => q[2])) - Math.min(...P.rects.map((q) => q[0])), plan: P, roof, floors, top: (i) => floors[i].position.y + 0.3 };
}
