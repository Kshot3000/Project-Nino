// Draws the pictures a realtor posts or prints: a square, a tall story and a letter-size flyer. Everything happens on this device.
import qrcode from 'qrcode-generator';
import { facts, num, usd } from './logic.js';
export const KINDS = { square: [1080, 1080, 'Square post'], story: [1080, 1920, 'Story'], flyer: [1700, 2200, 'Flyer to print'] };
const SHOW = '"Bricolage Grotesque Variable", system-ui, sans-serif', BODY = '"Hanken Grotesk Variable", system-ui, sans-serif';

/** Fills a box with a picture, centered, without stretching it. */
const cover = (c, im, x, y, w, h) => { const W = im.naturalWidth, H = im.naturalHeight, k = Math.max(w / W, h / H), sw = w / k, sh = h / k; c.drawImage(im, (W - sw) / 2, (H - sh) / 2, sw, sh, x, y, w, h); };
/** Words broken over lines, made smaller until they fit. Returns the height used; y is the top. */
export function words(c, text, x, y, w, { size, min = size * 0.5, lines = 2, weight = 650, font = SHOW, lead = 1.06, up = false }) {
  if (!text) return 0; let out;
  for (; ; size *= 0.94) { c.font = `${weight} ${size}px ${font}`; out = ['']; for (const t of text.split(/\s+/)) { const n = out.at(-1) ? `${out.at(-1)} ${t}` : t; if (c.measureText(n).width <= w || !out.at(-1)) out[out.length - 1] = n; else out.push(t); } if ((out.length <= lines && out.every((l) => c.measureText(l).width <= w)) || size < min) break; }
  if (out.length > lines) { out = out.slice(0, lines); out[lines - 1] = `${out[lines - 1].replace(/[\s,.]+$/, '')}…`; }
  const h = out.length * size * lead; c.textBaseline = 'alphabetic'; out.forEach((l, i) => c.fillText(l, x, (up ? y - h : y) + size * (0.82 + i * lead), w)); return h;
}
export const pill = (c, text, x, y, size, fill, ink) => { c.font = `650 ${size}px ${BODY}`; const w = c.measureText(text).width + size * 1.7, h = size * 2.1; c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill(); c.fillStyle = ink; c.textBaseline = 'middle'; c.fillText(text, x + size * 0.85, y + h * 0.53); return w; };
const code = (c, text, x, y, size) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), k = Math.floor(size / (n + 8)), pad = Math.floor((size - n * k) / 2); c.fillStyle = '#fff'; c.fillRect(x, y, size, size); c.fillStyle = '#13211b'; for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) if (q.isDark(r, i)) c.fillRect(x + pad + i * k, y + pad + r * k, k, k); };
export const goodLink = (s) => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };

/** kind is one of KINDS; pics are loaded images, the first being the main one. */
export async function draw(cv, kind, home, pics, agent, color) {
  await Promise.all([document.fonts.load(`650 40px ${SHOW}`), document.fonts.load(`650 40px ${BODY}`), document.fonts.load(`400 40px ${BODY}`)]).catch(() => {});
  const [W, H] = KINDS[kind]; cv.width = W; cv.height = H; const c = cv.getContext('2d'), m = kind === 'flyer' ? 110 : 72, link = goodLink(home.link), price = num(home.price) ? usd(num(home.price)) : '', who = [agent.name, agent.phone].filter(Boolean).join(', '), title = home.address || 'Your home’s address', tag = home.sample ? 'Example home' : home.status, act = color;
  c.fillStyle = '#eef2ee'; c.fillRect(0, 0, W, H);
  if (kind === 'flyer') {
    const top = 820; if (pics[0]) cover(c, pics[0], 0, 0, W, top); pill(c, tag, m, m, 38, '#fff', '#13211b');
    const small = pics.slice(1, 4); small.forEach((im, i) => { const w = (W - 24 * (small.length - 1)) / small.length; cover(c, im, i * (w + 24), top + 24, w, 290); });
    let y = top + (small.length ? 290 + 24 + 70 : 90); c.fillStyle = '#13211b'; const room = W - m * 2 - (price ? 520 : 0); const used = words(c, title, m, y, room, { size: 100, lines: 2 }); if (price) { c.fillStyle = act; c.textAlign = 'right'; words(c, price, W - m, y, 480, { size: 100, lines: 1 }); c.textAlign = 'left'; }
    y += used + 22; c.fillStyle = '#4d5b54'; y += words(c, [home.town, facts(home)].filter(Boolean).join('. '), m, y, W - m * 2, { size: 50, lines: 1, weight: 500, font: BODY }) + 24; if (home.open) { c.fillStyle = act; y += words(c, `Open house ${home.open}`, m, y, W - m * 2, { size: 50, lines: 1, weight: 650, font: BODY }) + 10; } y += 14;
    const foot = H - 300; c.fillStyle = '#13211b'; for (const f of String(home.features).split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6)) { if (y > foot - 70) break; c.fillStyle = act; c.beginPath(); c.arc(m + 10, y + 27, 9, 0, 7); c.fill(); c.fillStyle = '#13211b'; y += words(c, f, m + 44, y, W - m * 2 - 44, { size: 48, lines: 1, weight: 500, font: BODY }) + 14; }
    c.fillStyle = act; c.fillRect(0, foot, W, 300); if (link) code(c, link, W - m - 236, foot + 32, 236); c.fillStyle = '#fff'; const fw = W - m * 2 - (link ? 560 : 0); let fy = foot + 58; fy += words(c, agent.name || 'Your name', m, fy, fw, { size: 66, lines: 1 }) + 14; words(c, [agent.firm, agent.phone].filter(Boolean).join('. '), m, fy, fw, { size: 40, lines: 2, weight: 500, font: BODY });
    if (link) { c.textAlign = 'right'; words(c, 'Scan to walk through it', W - m - 268, foot + 100, 250, { size: 44, lines: 3 }); c.textAlign = 'left'; }
    return cv;
  }
  if (pics[0]) cover(c, pics[0], 0, 0, W, H); const g = c.createLinearGradient(0, H * 0.38, 0, H); g.addColorStop(0, 'rgb(8 14 11 / 0)'); g.addColorStop(0.55, 'rgb(8 14 11 / .62)'); g.addColorStop(1, 'rgb(8 14 11 / .9)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const safe = kind === 'story' ? 250 : m; pill(c, home.open && !home.sample ? 'Open house' : tag, m, safe, 36, '#fff', '#13211b');
  let y = H - (kind === 'story' ? 300 : m); c.fillStyle = 'rgb(255 255 255 / .9)'; const by = [who, agent.firm].filter(Boolean).join('. '); if (by) y -= words(c, by, m, y, W - m * 2, { size: 34, lines: 2, weight: 500, font: BODY, up: true }) + 30;
  c.fillStyle = '#fff'; const line = [price, facts(home)].filter(Boolean).join('. '); y -= words(c, line, m, y, W - m * 2, { size: 46, lines: 2, weight: 600, font: BODY, up: true }) + (line ? 20 : 0);
  if (home.open) y -= words(c, home.open, m, y, W - m * 2, { size: 46, lines: 1, weight: 600, font: BODY, up: true }) + 16;
  words(c, title, m, y, W - m * 2, { size: kind === 'story' ? 138 : 116, lines: 3, up: true }); return cv;
}
