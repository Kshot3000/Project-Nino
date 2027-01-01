// A tall, short video of the home for Reels, TikTok and Shorts, made on this device from the photos that are already here.
import { pill, words } from './cards.js';
import { facts, num, usd } from './logic.js';
const W = 1080, H = 1920, FADE = 0.5, MOST = 9, M = 72, TOP = 250, LOW = H - 420; // TOP and LOW keep words clear of the buttons those apps draw over a video

/** What is shown and for how long: the main photo, then room by room, then who to call. */
export function script(photos) { const P = photos.slice(0, MOST); return [...P.map((p, i) => ({ kind: i ? 'room' : 'open', pic: i, name: p.name ?? '', staged: !!p.stage, secs: i ? 2.9 : 3.4 })), { kind: 'end', secs: 3.8 }].map((s, i, all) => ({ ...s, from: all.slice(0, i).reduce((t, x) => t + x.secs - FADE, 0) })); }
export const lasts = (S) => S.at(-1).from + S.at(-1).secs;
/** The scenes on screen at a moment, the newer one fading in over the older. k is how far along each is, 0 to 1. say is how strongly its words show: the old ones are gone before the new ones come. */
const hold = (x) => Math.min(1, Math.max(0, x));
export const showing = (S, t) => S.filter((s) => t >= s.from && t < s.from + s.secs + 1e-6).map((s, i) => ({ s, k: Math.min(1, (t - s.from) / s.secs), see: i ? Math.min(1, (t - s.from) / FADE) : 1, say: Math.min(s.from ? hold((t - s.from) / (FADE / 2) - 1) : 1, s.kind === 'end' ? 1 : hold((s.from + s.secs - t) / (FADE / 2) - 1)) }));
/** The part of a photo to show: a wide photo is slowly crossed from side to side, a tall one slowly comes closer. */
export function part(w, h, k, way) {
  const wide = w / h > (W / H) * 1.15, zoom = wide ? 1 : 1 + 0.08 * (way > 0 ? k : 1 - k), s = Math.max(W / w, H / h) * zoom, sw = W / s, sh = H / s, room = Math.min(w - sw, sw * 0.9);
  return { x: (w - sw) / 2 + (wide ? way * (k - 0.5) * room : 0), y: (h - sh) / 2, w: sw, h: sh };
}
/** The kinds of video to ask the browser for. Instagram and TikTok take H.264 (avc1) in an mp4. */
const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
export const kindOf = (can) => TYPES.find(can) ?? '';

function paint(c, S, t, pics, home, agent, color) {
  c.globalAlpha = 1; c.fillStyle = '#13211b'; c.fillRect(0, 0, W, H);
  for (const { s, k, see, say } of showing(S, t)) {
    c.globalAlpha = see; const tag = home.sample ? 'Example home' : home.status, price = num(home.price) ? usd(num(home.price)) : '';
    if (s.kind === 'end') {
      c.fillStyle = color; c.fillRect(0, 0, W, H); c.globalAlpha = say; c.fillStyle = '#fff'; let y = 480; y += words(c, home.address || 'Come and see it', M, y, W - M * 2, { size: 128, lines: 3 }) + 30; y += words(c, [home.town, price].filter(Boolean).join('. '), M, y, W - M * 2, { size: 60, lines: 2, weight: 600 }) + 18; y += words(c, facts(home), M, y, W - M * 2, { size: 48, lines: 2, weight: 500 }) + 18; if (home.open && !home.sample) words(c, `Open house ${home.open}`, M, y, W - M * 2, { size: 48, lines: 2, weight: 650 });
      let b = LOW; if (agent.firm) b -= words(c, agent.firm, M, b, W - M * 2, { size: 46, lines: 2, weight: 500, up: true }) + 14; if (agent.phone) b -= words(c, agent.phone, M, b, W - M * 2, { size: 60, lines: 1, weight: 650, up: true }) + 10; words(c, agent.name || (home.sample ? 'Example home, not for sale' : ''), M, b, W - M * 2, { size: 84, lines: 2, up: true }); continue;
    }
    const im = pics[s.pic], a = part(im.width, im.height, k, s.pic % 2 ? -1 : 1); c.drawImage(im, a.x, a.y, a.w, a.h, 0, 0, W, H);
    const g = c.createLinearGradient(0, H * 0.45, 0, H); g.addColorStop(0, 'rgb(8 14 11 / 0)'); g.addColorStop(0.5, 'rgb(8 14 11 / .55)'); g.addColorStop(1, 'rgb(8 14 11 / .85)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (s.staged) pill(c, 'Virtually staged', M, TOP, 40, '#fff', '#13211b'); c.globalAlpha = say; if (!s.staged && s.kind === 'open') pill(c, home.open && !home.sample ? 'Open house' : tag, M, TOP, 40, '#fff', '#13211b');
    c.fillStyle = '#fff'; if (s.kind === 'room') { words(c, s.name, M, LOW, W - M * 2, { size: 96, lines: 2, up: true }); continue; }
    let y = LOW; if (agent.firm) y -= words(c, agent.firm, M, y, W - M * 2, { size: 38, lines: 1, weight: 500, up: true }) + 22; const line = [price, home.town].filter(Boolean).join('. '); if (line) y -= words(c, line, M, y, W - M * 2, { size: 58, lines: 2, weight: 600, up: true }) + 20; words(c, home.address || 'Come on in', M, y, W - M * 2, { size: 138, lines: 3, up: true });
  }
  c.globalAlpha = 1;
}

/** Plays the video once while the browser records it, then offers the file. */
export async function makeReel(home, photos, { el, btn, modal, toast, agent, color, deliver, load, name }) {
  const type = globalThis.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? kindOf((t) => MediaRecorder.isTypeSupported(t)) : ''; if (!type) return toast('This browser can’t make videos. Try Chrome, or Safari on a newer iPhone.');
  toast('Getting the photos ready'); const P = photos.slice(0, MOST), pics = [], used = []; for (const p of P) try { pics.push(await load(p, H)); used.push(p); } catch { /* a photo that can't be read is left out */ } if (used.length < 2) { pics.forEach((i) => i.close?.()); return toast('The video needs at least two photos that open.'); }
  await Promise.all(['650 40px "Bricolage Grotesque Variable"', '650 40px "Hanken Grotesk Variable"'].map((f) => document.fonts.load(f))).catch(() => {});
  const S = script(used), end = lasts(S), cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = cv.getContext('2d', { alpha: false }), bar = el('progress', { max: 100, value: 0, 'aria-label': 'Making the video' }), says = el('p', { class: 'small', 'aria-live': 'polite' }, `This takes ${Math.round(end)} seconds. Keep this page open.`), box = el('div', { class: 'reel' }, cv), acts = el('div', { class: 'acts' });
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'The video as it is made'); paint(c, S, 0, pics, home, agent, color);
  const stream = cv.captureStream(30), bits = []; let rec, url = '', over = false, raf = 0, t = 0, last = 0; try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 }); } catch { pics.forEach((i) => i.close?.()); return toast('This browser couldn’t start the video. Try Chrome or Safari on a phone.'); }
  const d = modal('A video of the home', box, bar, says, acts), tidy = () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', away); stream.getTracks().forEach((x) => x.stop()); pics.splice(0).forEach((i) => i.close?.()); };
  const step = (now) => { t += Math.min(0.1, Math.max(0, (now - (last || now)) / 1000)); last = now; paint(c, S, Math.min(t, end), pics, home, agent, color); bar.value = Math.min(100, (100 * t) / end); if (t < end + 0.1) raf = requestAnimationFrame(step); else rec.stop(); };
  // a page in the background stops drawing, so the recording waits with it
  const away = () => { if (rec.state === 'inactive') return; if (document.hidden) { rec.pause(); cancelAnimationFrame(raf); } else { last = 0; rec.resume(); raf = requestAnimationFrame(step); } };
  rec.ondataavailable = (e) => e.data.size && bits.push(e.data); rec.onerror = () => { over = true; tidy(); d.close(); toast('The video stopped. Close other apps and try again.'); };
  rec.onstop = () => { tidy(); if (over) return; const plain = type.split(';')[0], blob = new Blob(bits, { type: plain }), ok = /avc1/.test(rec.mimeType || type); if (!blob.size) { d.close(); return toast('The video came out empty. Try again, or use another browser.'); }
    url = URL.createObjectURL(blob); box.replaceChildren(el('video', { src: url, controls: true, playsInline: true, loop: true, muted: true, autoplay: true, 'aria-label': 'The finished video' })); bar.remove(); says.textContent = `${ok ? 'It has no sound, so you can add music in the app you post it in.' : 'Instagram may not take the kind of video this browser makes. Chrome or Safari on a phone usually makes the right one.'} ${S.some((s) => s.staged) ? 'Staged rooms say so on the picture.' : ''}`.trim();
    acts.replaceChildren(btn('Save the video', () => deliver(blob, `${name}-video.${plain.endsWith('mp4') ? 'mp4' : 'webm'}`))); };
  d.addEventListener('close', () => { over = true; if (rec.state !== 'inactive') rec.stop(); tidy(); if (url) URL.revokeObjectURL(url); });
  document.addEventListener('visibilitychange', away); rec.start(1000); raf = requestAnimationFrame(step);
}
