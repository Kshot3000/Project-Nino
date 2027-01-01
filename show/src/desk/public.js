// What a home's own web page may show. This is the only list: everything not named here stays private, and the database refuses anything else too
// (only_public in supabase/migrations). Visitors, offers, what is owed, fees, comparable sales, the plan and room notes are never on it.
import { cleanAround } from './around.js';
import { route, texts } from './logic.js';
export const FACTS = ['address', 'town', 'price', 'beds', 'baths', 'sqft', 'year', 'kind', 'status', 'features', 'open', 'tax', 'hoa'], AGENT = ['name', 'firm', 'phone', 'email'];
const text = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : ''), unit = (v) => Math.min(1, Math.max(0, +v || 0)), only = (o, keys, n) => Object.fromEntries(keys.map((k) => [k, text(o?.[k], n)]));

/** pics: the stored names of each photo's public copies, by photo id: { pic, bare }. bare is the real photo of a room that pic shows with furniture added. Photos without a copy are left out, and so are doorways to them. */
export function publicHome(h, agent, color, pics) {
  const around = cleanAround(h.around), by = new Map(h.photos.map((p) => [p.id, p])), ids = route(h.photos).filter((id) => pics.has(id)), have = new Set(ids);
  return { ...only(h, FACTS, 2000), listing: text(texts(h, agent).listing, 6000), sample: h.sample === true, agent: { ...only(agent, AGENT, 80), color: /^#[0-9a-f]{6}$/i.test(color) ? color : '' },
    schools: around.schools.filter((s) => s.on).map(({ name, miles }) => ({ name, miles })), trips: around.trips.map(({ to, mins, how }) => ({ to, mins, how })), // schools the realtor left out stay out
    rooms: ids.map((id) => { const p = by.get(id); return { id, name: text(p.name, 60), ...pics.get(id), w: +p.w || 3, h: +p.h || 2, doors: p.doors.filter((d) => have.has(d.to)).map((d) => ({ x: unit(d.x), y: unit(d.y), to: d.to, say: text(d.say, 60) })) }; }) };
}
/** A short mark that changes when the public page would, so the realtor hears that it is out of date. */
export function publicMark(h, agent, color) { const s = JSON.stringify([publicHome(h, agent, color, new Map(h.photos.map((p) => [p.id, { pic: '' }]))), h.photos.map((p) => [p.id, p.fix ?? 0, p.stage ?? 0])]); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { a = (a * 33) ^ s.charCodeAt(i); b = (b * 31) ^ s.charCodeAt(i); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

/** What the page does with an answer from the database: believe nothing about it. photos is the address every picture must start with. */
export function readPublic(o, photos) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null; const list = (v, n) => (Array.isArray(v) ? v.slice(0, n).filter((x) => x && typeof x === 'object') : []), id = (v) => text(v, 60).replace(/[^\w-]/g, '');
  const file = (v) => typeof v === 'string' && /^[\w-]{1,90}$/.test(v);
  const rooms = list(o.rooms, 60).filter((r) => file(r.pic)).map((r) => ({ id: id(r.id), name: text(r.name, 60), src: `${photos}${r.pic}`, ...(file(r.bare) && { bare: `${photos}${r.bare}` }), w: +r.w > 0 ? +r.w : 3, h: +r.h > 0 ? +r.h : 2, doors: list(r.doors, 12).map((d) => ({ x: unit(d.x), y: unit(d.y), to: id(d.to), say: text(d.say, 60) })) }));
  return { home: { ...only(o, FACTS, 2000), words: { listing: text(o.listing, 6000) }, sample: o.sample === true, around: cleanAround({ schools: list(o.schools, 40).map((s, i) => ({ ...s, id: `s${i}`, on: true })), trips: list(o.trips, 20).map((t, i) => ({ ...t, id: `t${i}` })) }) }, agent: only(o.agent, AGENT, 80), color: /^#[0-9a-f]{6}$/i.test(o.agent?.color ?? '') ? o.agent.color : '', rooms };
}
/** The end of a home's link: its address in words, then the code. Only the code counts, so an old link still works after the address changes. */
export const linkEnd = (h, code) => `${text(h.address, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${code}`.replace(/^-/, '');
export const codeIn = (search) => /(?:^\??|-)([0-9a-f]{20})(?=$|&)/.exec(search)?.[1] ?? '';
