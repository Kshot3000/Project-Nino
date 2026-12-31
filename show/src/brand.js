// "Put your name on it": the visitor's own name and color on every page. Kept in this browser tab or in the link they share, and sent nowhere.
const KEY = 'show-name', LIMIT = { name: 40, firm: 50, phone: 24, email: 80 };
const clean = (o) => { const r = {}; for (const k in LIMIT) if (typeof o?.[k] === 'string' && o[k].trim()) r[k] = o[k].replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, LIMIT[k]); if (/^#[0-9a-f]{6}$/i.test(o?.color ?? '')) r.color = o.color.toLowerCase(); return r; };
const enc = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
// white words sit on this color, so a pale pick is darkened until they can be read
const readable = (h) => { let c = h; for (let i = 0; i < 30 && 1.05 / (lum(c) + 0.05) < 4.8; i++) c = '#' + [1, 3, 5].map((j) => Math.round(parseInt(c.slice(j, j + 2), 16) * 0.92).toString(16).padStart(2, '0')).join(''); return c; };
let me = {}; try { me = clean(JSON.parse(sessionStorage.getItem(KEY) ?? '{}')); } catch {}
const m = location.hash.match(/for=([\w-]+)/); if (m) try { me = clean(dec(m[1])); sessionStorage.setItem(KEY, JSON.stringify(me)); } catch {}
const own = new WeakMap();
export const brand = () => me;
export function paint() {
  for (const e of document.querySelectorAll('[data-b]')) { if (!own.has(e)) own.set(e, e.textContent); const v = me[e.dataset.b]; e.textContent = v || own.get(e); }
  for (const e of document.querySelectorAll('[data-b-if]')) e.hidden = !me[e.dataset.bIf];
  const r = document.documentElement; if (me.color) { r.style.setProperty('--act', readable(me.color)); r.dataset.branded = ''; } else { r.style.removeProperty('--act'); delete r.dataset.branded; }
}
export function setBrand(o) { me = clean(o); try { Object.keys(me).length ? sessionStorage.setItem(KEY, JSON.stringify(me)) : sessionStorage.removeItem(KEY); } catch {} paint(); }
export const shareLink = (page) => `${new URL(page, document.baseURI).href.split('#')[0]}#for=${enc(me)}`;
