// Homes, visitors and photos are kept in this browser (IndexedDB) and, without an account, sent nowhere. If the browser won't keep them, they last until the tab closes and the page says so.
// With an account, sync.js keeps a copy there too, and hears of every change through watch().
let db = null, heard = () => {}; const mem = { homes: new Map(), pics: new Map(), set: new Map() };
const wrap = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function open() { try { const r = indexedDB.open('nino-desk', 1); r.onupgradeneeded = () => { for (const s of ['homes', 'pics', 'set']) r.result.createObjectStore(s); }; db = await Promise.race([wrap(r), new Promise((_, no) => setTimeout(() => no(Error('slow')), 4000))]); } catch { db = null; } return !!db; }
const at = (s, mode = 'readonly') => db.transaction(s, mode).objectStore(s);
export const get = (s, k) => (db ? wrap(at(s).get(k)) : Promise.resolve(mem[s].get(k)));
export const all = (s) => (db ? wrap(at(s).getAll()) : Promise.resolve([...mem[s].values()]));
/** Calls fn(store, key, gone) after each change made on this device. Changes that came from the account use quiet and stay unheard. */
export const watch = (fn) => { heard = fn; };
export const put = async (s, k, v, quiet) => { if (s === 'pics' && !quiet) heard(s, k, false); /* first too, so a photo is never stored without being marked as changed */ if (!db) mem[s].set(k, structuredClone(v)); else await new Promise((ok, no) => { const t = db.transaction(s, 'readwrite'); t.objectStore(s).put(v, k); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); if (!quiet) heard(s, k, false); };
export const del = async (s, k, quiet) => { if (!db) mem[s].delete(k); else await wrap(at(s, 'readwrite').delete(k)); if (!quiet) heard(s, k, true); };
/** Empties this device. */
export const clear = async () => { for (const s of ['homes', 'pics', 'set']) { mem[s].clear(); if (db) await wrap(at(s, 'readwrite').clear()); } };
export const keep = () => navigator.storage?.persist?.().catch(() => false);
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/** A photo from a phone, turned the right way up and made small enough to send. Drawing it again also drops the location hidden in the file. */
export async function shrink(file, max = 1800) {
  let im; try { im = await createImageBitmap(file); } catch { const u = URL.createObjectURL(file); try { im = new Image(); im.src = u; await im.decode(); } finally { URL.revokeObjectURL(u); } }
  const W = im.naturalWidth ?? im.width, H = im.naturalHeight ?? im.height, k = Math.min(1, max / Math.max(W, H)), cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); im.close?.();
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.84)); if (!blob) throw Error('This browser could not read the photo'); return { blob, w: cv.width, h: cv.height };
}
export const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
