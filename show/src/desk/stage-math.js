// The arithmetic of virtual staging: where the camera stood, what can be put in the room, and what a saved room may hold. No page code, so tests/desk.test.mjs can check it.
/** kind: [words, footprint guess in meters, file or '' when it is made in code, turn that makes it face the camera] */
export const PIECES = { sofa: ['Sofa', ''], leather: ['Leather sofa', 'leather-sofa'], armchair: ['Armchair', 'armchair'], lounge: ['Lounge chair', 'lounge'], coffee: ['Coffee table', 'coffee', 90], side: ['Side table', 'side'], rug: ['Rug', ''], lamp: ['Floor lamp', ''], plant: ['Tall plant', 'plant'], leafy: ['Leafy plant', 'leafy'], cabinet: ['Cabinet', 'cabinet'], shelves: ['Shelves', 'shelves', -90], bed: ['Bed', ''], table: ['Dining table', 'table'], chair: ['Dining chair', 'chair'] };
export const TINTS = ['Light', 'Grey', 'Green', 'Blue', 'Rust'];
/** Rooms furnished in one tap: [kind, meters right of the middle, meters away, turn]. The realtor moves things from there. */
export const SETS = {
  living: ['Living room', [['rug', 0, 3.7, 0], ['sofa', 0, 4.7, 0], ['coffee', 0, 3.6, 0], ['armchair', -1.75, 3.5, 65], ['lamp', 1.5, 4.75, 0], ['plant', -1.6, 4.9, 0]]],
  bedroom: ['Bedroom', [['rug', 0, 3.7, 0], ['bed', 0, 4.2, 0], ['side', -1.25, 5, 0], ['side', 1.25, 5, 0], ['leafy', 2.1, 4.6, 0]]],
  dining: ['Dining room', [['rug', 0, 3.9, 0], ['table', 0, 3.9, 0], ['chair', -0.45, 4.6, 0], ['chair', 0.45, 4.6, 0], ['chair', -0.45, 3.2, 180], ['chair', 0.45, 3.2, 180], ['plant', 1.9, 4.9, 0]]],
  office: ['Study', [['rug', 0, 3.7, 0], ['lounge', -0.9, 3.9, 35], ['side', 0.1, 4.2, 0], ['shelves', 1.3, 4.9, 0], ['lamp', -1.8, 4.5, 0]]],
};
export const MOST = 24;
const clamp = (v, lo, hi, or) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : or);
/** eye: how high the horizon sits in the photo (0 top, 1 bottom). tall: camera height in meters. wide: how much the lens takes in, side to side, in degrees. */
export const newStage = (ratio = 1.5) => ({ eye: 0.45, tall: 1.4, wide: ratio < 1 ? 50 : 70, light: 0, from: 1, items: [] });
export function cleanStage(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.items)) return null; const d = newStage();
  const items = s.items.slice(0, MOST).filter((i) => i && Object.hasOwn(PIECES, i.kind)).map((i) => ({ kind: i.kind, x: clamp(i.x, -12, 12, 0), z: clamp(i.z, 0.6, 16, 4), turn: clamp(i.turn, -360, 360, 0), size: clamp(i.size, 0.5, 1.8, 1), tint: Math.round(clamp(i.tint, 0, TINTS.length - 1, 0)) }));
  return items.length ? { eye: clamp(s.eye, 0.05, 0.95, d.eye), tall: clamp(s.tall, 0.6, 2.6, d.tall), wide: clamp(s.wide, 40, 115, d.wide), light: clamp(s.light, -50, 50, 0), from: [-1, 0, 1].includes(s.from) ? s.from : 1, items } : null;
}
/** The upright angle of view and the downward tilt, in radians, that put the horizon where the photo has it. */
export function lens({ eye, wide }, ratio) { const up = Math.tan((wide * Math.PI) / 360) / ratio; return { fov: 2 * Math.atan(up), tilt: Math.atan((1 - 2 * eye) * -up) }; }
/** Where on the floor a spot of the photo is: { x, z } in meters, or null above the horizon. */
export function floorAt(s, ratio, x, y) {
  const { fov, tilt } = lens(s, ratio), up = Math.tan(fov / 2), dx = (2 * x - 1) * up * ratio, dy = (1 - 2 * y) * up, c = Math.cos(tilt), n = Math.sin(tilt), ry = dy * c + n, rz = c - dy * n; if (ry > -0.02) return null; const t = s.tall / -ry; return { x: dx * t, z: rz * t };
}
/** How bright the floor half of a photo is, and the color of its light, so furniture can match it. */
export function mood(px) { let n = 0, sum = 0, r = 0, b = 0, g = 0; for (let i = (px.length >> 3) * 4; i < px.length; i += 4) { const y = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255; sum += y; n++; if (y > 0.2 && y < 0.95) { r += px[i]; g += px[i + 1]; b += px[i + 2]; } } const m = n ? sum / n : 0.5, k = (v) => (g ? clamp(1 + (v / g - 1) * 0.5, 0.8, 1.2, 1) : 1); return { bright: clamp(0.42 + m * 1.1, 0.5, 1.35, 1), tint: [k(r), 1, k(b)] }; }
