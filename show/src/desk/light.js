// The arithmetic of a photo touch-up: light, color, contrast and a level horizon. It only changes how a photo was lit and held, never what is in it. No page code, so tests/desk.test.mjs can check it.
export const NONE = { light: 0, warm: 0, depth: 0, tilt: 0 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), LIMIT = { light: 100, warm: 100, depth: 100, tilt: 10 };
export const cleanFix = (f) => Object.fromEntries(Object.keys(NONE).map((k) => [k, clamp(Number.isFinite(+f?.[k]) ? +f[k] : 0, -LIMIT[k], LIMIT[k])]));
export const plainFix = (f) => Object.keys(NONE).every((k) => !f?.[k]);

/** Three lookup tables, one each for red, green and blue. Black stays black and white stays white, so windows don't turn grey. */
export function curves({ light = 0, warm = 0, depth = 0 }) {
  const bend = 2 ** (-light / 90), d = depth / 100, gain = [1 + warm * 0.0016, 1, 1 - warm * 0.0016];
  return gain.map((g) => Uint8ClampedArray.from({ length: 256 }, (_, i) => { let x = Math.min(1, (i / 255) * g) ** bend; const s = x * x * (3 - 2 * x); x = d >= 0 ? x + d * 0.7 * (s - x) : x + d * 0.35 * (x - 0.5) * 4 * x * (1 - x); return Math.round(x * 255); }));
}
export function tone(px, fix) { const [r, g, b] = curves(fix); for (let i = 0; i < px.length; i += 4) { px[i] = r[px[i]]; px[i + 1] = g[px[i + 1]]; px[i + 2] = b[px[i + 2]]; } return px; }

/** Settings that suit this photo, from its own pixels. Gentle on purpose: a good photo gets almost nothing. Tilt is left to the eye. */
export function suggest(px) {
  const seen = new Uint32Array(256); let n = 0, R = 0, B = 0, grey = 0;
  for (let i = 0; i < px.length; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2], y = 0.2126 * r + 0.7152 * g + 0.0722 * b, hi = Math.max(r, g, b); seen[Math.round(y)]++; n++; if (y > 70 && y < 245 && hi - Math.min(r, g, b) < hi * 0.42) { R += r; B += b; grey++; } }
  if (!n) return { ...NONE }; const at = (p) => { let c = 0; for (let i = 0; i < 256; i++) if ((c += seen[i]) >= p * n) return i; return 255; };
  const mid = clamp(at(0.5) / 255, 0.02, 0.98), want = 0.5, light = mid < want - 0.04 ? clamp(-75 * Math.log2(Math.log(want - 0.02) / Math.log(mid)), 0, 55) : mid > 0.8 ? -10 : 0, span = (at(0.98) - at(0.02)) / 255;
  // walls and ceilings are close to grey, so their color tells how yellow or blue the light was; correct part of it, since some warmth is real
  const cast = grey > n * 0.12 ? (B - R) / (B + R) : 0;
  return { light: Math.round(light), warm: Math.abs(cast) < 0.02 ? 0 : Math.round(clamp(cast * 280, -35, 35)), depth: Math.round(clamp((0.92 - span) * 90, 0, 22) + (light > 20 ? 6 : 0)), tilt: 0 };
}

/** How much a photo must grow so that a turned one still fills its frame. */
export const grow = (tilt, w, h) => { const a = (Math.abs(tilt) * Math.PI) / 180; return Math.cos(a) + Math.sin(a) * Math.max(w / h, h / w); };
/** Where a spot of the photo lands after the photo is turned from one tilt to another, so doorways stay on their doors. */
export function moveSpot({ x, y }, from, to, w, h) {
  const turn = (X, Y, deg, k) => { const a = (deg * Math.PI) / 180; return [k * (X * Math.cos(a) - Y * Math.sin(a)), k * (X * Math.sin(a) + Y * Math.cos(a))]; };
  let [X, Y] = turn((x - 0.5) * w, (y - 0.5) * h, -from, 1 / grow(from, w, h)); [X, Y] = turn(X, Y, to, grow(to, w, h)); return { x: +clamp(X / w + 0.5, 0.02, 0.98).toFixed(4), y: +clamp(Y / h + 0.5, 0.02, 0.98).toFixed(4) };
}
