// The light over Palatine on a June day: where the sun stands, and the colors that go with it.
const LAT = (42.1 * Math.PI) / 180, DEC = (23.2 * Math.PI) / 180, NOON = 12.87;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Direction towards the sun. x is east, y is up, z is south. */
export function sun(hour) {
  const H = ((hour - NOON) * 15 * Math.PI) / 180;
  const alt = Math.asin(Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DEC) * Math.cos(LAT));
  return { x: -Math.sin(az) * Math.cos(alt), y: Math.sin(alt), z: Math.cos(az) * Math.cos(alt), alt };
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
// hour, top of the sky, bottom of the sky, sunlight, light from the sky
const DAY = [
  [4.6, '#0e2145', '#2f4d7a', '#6f8fd0', '#4a659c'], [5.7, '#5f8fc4', '#ffc4a3', '#ffb07a', '#a9b9d8'], [7.5, '#6db8ee', '#ffeedd', '#ffdcb0', '#cfe2f3'],
  [9, '#55abec', '#eaf5fc', '#ffeccf', '#d6e8f8'], [10, '#4aa5ea', '#d6eefc', '#fff3df', '#d9ebfa'], [16, '#4aa3e8', '#d9effb', '#fff1da', '#d9ebfa'], [18.6, '#5aa3dc', '#ffe3b4', '#ffd08c', '#cfdcec'],
  [20, '#4576b4', '#ffb184', '#ff9f62', '#a5b2d6'], [20.8, '#2a4a86', '#ec8a78', '#c58aa0', '#7f8fc4'], [21.8, '#0e2145', '#33548a', '#7c9ade', '#5571ab'],
].map(([h, ...c]) => [h, ...c.map(hex)]);
export function colors(hour) {
  const h = clamp(hour, DAY[0][0], DAY.at(-1)[0]); let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] < h) i++;
  const [a, b] = [DAY[i], DAY[i + 1]], t = (h - a[0]) / (b[0] - a[0]);
  const at = (k) => a[k].map((v, j) => mix(v, b[k][j], t));
  return { top: at(1), low: at(2), sun: at(3), sky: at(4), glow: Math.max(smooth(19.6, 21, hour), 1 - smooth(5, 6.2, hour)) };
}
export const css = (c, a = 1) => `rgb(${c.map(Math.round).join(' ')} / ${a})`;
export const clock = (hour) => { const m = Math.round((hour * 60) / 5) * 5, h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
