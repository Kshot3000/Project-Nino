// Predicts each recent sale from the sales before it, to show how far off the price range is. Run after "npm run site".
import { readFileSync } from 'node:fs';
import '../assets/value.js';
const { similar, range, months } = globalThis.homeValue, { homes } = JSON.parse(readFileSync('dist-site/data/records.json', 'utf8')), off = []; let inside = 0, width = 0;
for (const h of homes) for (const [when, price] of h[9]) { const t = months(when); if (t <= 2025 * 12 + 6 || price < 1e5 || !h[3]) continue; const r = range(h, similar(h, homes, t - 2, 8), t); if (!r) continue; off.push(Math.abs(r.mid - price) / price); inside += price >= r.low && price <= r.high; width += (r.high - r.low) / r.mid; }
off.sort((a, b) => a - b); console.log(`${off.length} sales. Middle of the range typically ${(off[off.length >> 1] * 100).toFixed(1)}% off. ${((inside / off.length) * 100).toFixed(0)}% inside the range, which is ${((width / off.length) * 100).toFixed(0)}% wide.`);
