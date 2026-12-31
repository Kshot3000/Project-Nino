// Touch-ups for a photo: light, warmth, contrast and a level horizon, with before and after side by side. The first version is always kept.
import { cleanFix, grow, moveSpot, NONE, plainFix, suggest, tone } from './light.js';
import * as store from './store.js';
const SLIDERS = [['light', 'Light', 'Darker', 'Brighter', 100, 1], ['warm', 'Color', 'Cooler', 'Warmer', 100, 1], ['depth', 'Contrast', 'Softer', 'Stronger', 100, 1], ['tilt', 'Level', 'Turn left', 'Turn right', 10, 0.1]];

/** The photo as it was first added. */
async function first(p, base) { const b = p.was ? await fetch(base + p.was).then((r) => r.blob()) : p.fix ? await store.get('pics', `${p.id}-was`) : p.src ? await fetch(base + p.src).then((r) => r.blob()) : await store.get('pics', p.id); if (!b) throw Error('no photo'); return b; }
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function drawn(im, fix, max) {
  const k = Math.min(1, max / Math.max(im.width, im.height)), cv = canvas(Math.round(im.width * k), Math.round(im.height * k)), g = cv.getContext('2d', { willReadFrequently: true }), s = grow(fix.tilt, cv.width, cv.height);
  g.translate(cv.width / 2, cv.height / 2); g.rotate((fix.tilt * Math.PI) / 180); g.scale(s, s); g.drawImage(im, -cv.width / 2, -cv.height / 2, cv.width, cv.height); g.setTransform(1, 0, 0, 1, 0, 0);
  if (fix.light || fix.warm || fix.depth) { const d = g.getImageData(0, 0, cv.width, cv.height); tone(d.data, fix); g.putImageData(d, 0, 0); } return cv;
}
const best = (im) => { const cv = drawn(im, NONE, 240); return suggest(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data); };

/** Writes the touched-up photo in place of the shown one, and moves its doorways with it. No fix at all brings the first photo back. */
async function apply(p, fix, base, im) {
  const from = p.fix?.tilt ?? 0; p.doors.forEach((d) => Object.assign(d, moveSpot(d, from, fix.tilt, p.w, p.h)));
  if (plainFix(fix)) { if (!p.fix) return; if (p.was) { p.src = p.was; delete p.was; await store.del('pics', p.id); } else { await store.put('pics', p.id, await store.get('pics', `${p.id}-was`)); await store.del('pics', `${p.id}-was`); } delete p.fix; return; }
  const cv = drawn(im, fix, 1800), blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.88)); if (!blob) throw Error('no photo');
  if (!p.fix) { if (p.src) { p.was = p.src; delete p.src; } else await store.put('pics', `${p.id}-was`, await store.get('pics', p.id)); } await store.put('pics', p.id, blob); p.fix = fix;
}

/** Touches up every photo that hasn't been done by hand. Returns how many changed, and a way back. */
export async function touchAll(photos, base, step) {
  const done = []; for (const p of photos) { if (p.fix) continue; try { const im = await createImageBitmap(await first(p, base)), fix = best(im); if (!plainFix(fix)) { await apply(p, fix, base, im); done.push(p); } im.close(); } catch { /* a photo that can't be read stays as it is */ } step?.(); }
  return { count: done.length, back: async () => { for (const p of done) if (p.fix) await apply(p, { ...NONE }, base); } };
}

export async function touchUp(p, { el, btn, modal, base, toast, after }) {
  let im; try { im = await createImageBitmap(await first(p, base)); } catch { return toast('This photo couldn’t be opened.'); }
  const fix = cleanFix(p.fix ?? best(im)), before = drawn(im, NONE, 1000), now = el('div', { class: 'shot' }), split = el('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Slide between before and after', oninput: () => now.style.setProperty('--cut', `${split.value}%`) }), rows = new Map(); let grid = 0; before.className = 'was'; let t = 0;
  const paint = () => { t = 0; const cv = drawn(im, fix, 1000); cv.className = 'new'; $new?.replaceWith(cv); $new = cv; for (const [k, o] of rows) { o.input.value = fix[k]; o.out.textContent = fix[k] ? `${fix[k] > 0 ? '+' : ''}${k === 'tilt' ? `${fix[k].toFixed(1)}°` : fix[k]}` : '0'; } }, soon = () => { t ||= requestAnimationFrame(paint); };
  let $new = canvas(1, 1); now.append(before, $new, el('i', { class: 'cut' }), el('span', { class: 'tag l' }, 'Before'), el('span', { class: 'tag r' }, 'After'), split); now.style.aspectRatio = `${im.width}/${im.height}`; now.style.setProperty('--cut', '50%'); before.setAttribute('aria-hidden', 'true');
  const sliders = SLIDERS.map(([k, label, lo, hi, max, step]) => { const out = el('output'), input = el('input', { type: 'range', min: -max, max, step, 'aria-label': `${label}: ${lo.toLowerCase()} to ${hi.toLowerCase()}`, oninput: () => { fix[k] = +input.value; soon(); if (k === 'tilt') { now.classList.add('leveling'); clearTimeout(grid); grid = setTimeout(() => now.classList.remove('leveling'), 1500); } } }); rows.set(k, { input, out }); return el('div', { class: 'slide' }, el('b', {}, label), out, input, el('span', {}, lo), el('span', {}, hi)); });
  const set = (f) => { Object.assign(fix, f); soon(); }, keep = async (f) => { go.disabled = true; try { await apply(p, f, base, im); d.close(); after(); } catch { go.disabled = false; toast('This device is out of space, so the photo wasn’t changed.'); } }, go = btn('Use this photo', () => keep({ ...fix }));
  const d = modal('Touch up this photo', now, el('div', { class: 'slides' }, sliders), el('div', { class: 'acts' }, go, btn('Suggest for me', () => set({ ...best(im), tilt: fix.tilt }), true), p.fix ? btn('Go back to the first photo', () => keep({ ...NONE }), true) : btn('Start from zero', () => set(NONE), true)), el('p', { class: 'small' }, 'This changes only the light, the color and the angle. It never adds or removes anything, so buyers see the real home.'));
  d.classList.add('wide'); d.addEventListener('close', () => im.close()); paint();
}
