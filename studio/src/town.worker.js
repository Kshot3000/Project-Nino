import { fences, ground, houses } from './town.js';

onmessage = async ({ data: { url, yard } }) => {
  try {
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); }, extra = yard && get(yard).catch(() => null), d = await get(url), parts = [ground(d), houses(d)], list = await extra; if (list) parts.push(fences(list));
    delete d.road; delete d.walk; delete d.drive; delete d.pitch; delete d.water; delete d.ballast;
    postMessage({ d, parts }, parts.flatMap((p) => Object.values(p).map((a) => a.buffer)));
  } catch (e) { postMessage({ error: String(e) }); }
};
