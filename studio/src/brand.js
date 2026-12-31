// "See it with your name": shows the whole site with another realtor's name, photo and color. It stays in this browser tab.
// The real agent's reviews, awards and articles are left out, and forms send nothing.
const KEY = 'nino-brand', D = document.body.dataset, text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const box = { get() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); return true; } catch { return false; } } };

/** Darkens a color until white words on it are easy to read. */
export function readable(hex) {
  let c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); const lin = (v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4), light = () => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  while (1.05 / (light() + 0.05) < 4.6) c = c.map((v) => v * 0.95); return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
export function clean(b) {
  const name = text(b?.name, 60); if (!name) return null;
  return { name, first: name.split(' ')[0], brokerage: text(b.brokerage, 80), phone: text(b.phone, 24).replace(/[^\d()+. -]/g, ''), color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '', photo: /^data:image\/(jpeg|webp|png);base64,[\w+/=]+$/.test(b.photo ?? '') ? b.photo : '' };
}
export const save = (b) => box.set(b);
/** A link that opens the site with this name on it. The details sit after the #, which browsers never send to a server. */
export const link = (b) => { const { photo, first, ...rest } = b, bytes = new TextEncoder().encode(JSON.stringify(rest)); return `${new URL(`${D.root || './'}index.html`, location.href).href.split('#')[0]}#for=${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`; };

if (location.hash.startsWith('#for=')) {
  try { const b = clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(5).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))); if (b) box.set(b); } catch { /* a broken link shows the site as it is */ }
  history.replaceState(null, '', location.pathname + location.search);
}
export const brand = clean(box.get());

if (brand) {
  const was = { ...D }; D.wasFirst = was.first; const site = brand.brokerage || brand.name, swap = [[was.site, site], [was.name, brand.name], [was.brokerage, brand.brokerage || 'Your brokerage'], [was.office, 'Your office address'], [was.phone, brand.phone || 'Your phone'], [was.email, 'you@yourname.com'], [`${was.first}’s`, `${brand.first}’s`]].filter(([a]) => a), one = new RegExp(`\\b${was.first}\\b`, 'g');
  const put = (s) => { for (const [a, b] of swap) s = s.replaceAll(a, b); return s.replace(one, brand.first); };
  if (D.own != null) location.replace(`${D.root || './'}index.html`);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = put(n.data); if (t !== n.data) n.data = t; }
  document.querySelectorAll('[aria-label],[alt],[data-ask],[placeholder]').forEach((e) => { for (const k of ['aria-label', 'alt', 'data-ask', 'placeholder']) if (e.hasAttribute(k)) e.setAttribute(k, put(e.getAttribute(k))); });
  document.querySelectorAll('a[href^="tel:"]').forEach((a) => { if (brand.phone) a.href = `tel:${brand.phone.replace(/[^\d+]/g, '')}`; else a.removeAttribute('href'); }); document.querySelectorAll('a[href^="mailto:"]').forEach((a) => a.removeAttribute('href'));
  document.querySelectorAll('.face').forEach((i) => { if (brand.photo) i.src = brand.photo; else i.remove(); }); document.querySelectorAll('[data-bio]').forEach((e) => { e.textContent = e.dataset.bio; });
  document.title = put(document.title); D.first = brand.first; D.name = brand.name; D.tel = brand.phone.replace(/\D/g, ''); D.leads = ''; document.body.classList.add('branded');
  if (brand.color) { const c = readable(brand.color), s = document.documentElement.style; s.setProperty('--blue', c); s.setProperty('--act', c); }
}

/** The voice guide's own data, with the new name and without anything that is about the real agent. */
export async function guideData(base) {
  const [d, a] = await Promise.all(['guide', 'guide-answers'].map(async (f) => (await fetch(new URL(`data/${f}.json`, base))).json())), from = new URL('data/guide.json', base), about = new RegExp(`\\b${D.wasFirst}\\b`);
  d.agent = { name: brand.name, first: brand.first, phone: brand.phone || 'the number on this page' }; for (const o of d.homes) if (o.img) o.img = new URL(o.img, from).href;
  // The guide finds answers by their place in the list, so an answer about the real agent is swapped, not removed
  const blob = (x) => URL.createObjectURL(new Blob([JSON.stringify(x)], { type: 'application/json' }));
  return { data: blob(d), answers: blob(a.map((x) => (about.test(x.join(' ')) ? ['', `That is a question for ${brand.first}.`, 'contact.html'] : x))) };
}
