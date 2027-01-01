// Keeps this device and the account the same. No page, no browser storage and no network in here: the caller hands those in, so tests/cloud.test.mjs can play out
// two devices, lost connections and edits at the same moment. Each device remembers the last copy it shared with the account, and merge.js joins the rest.
import { merge, same } from './merge.js';
export const newState = (owner = '') => ({ owner, since: 0, docs: {}, gone: {}, pics: {} });
const copy = (v) => (v == null ? v : structuredClone(v)), at = (kind, id) => `${kind}/${id}`, split = (k) => [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)];

/**
 * One round. local: { list() -> [{ kind, id, data }], get(kind, id), apply(kind, id, data or null), needs() -> Set of photo ids, turn(id) -> how often that photo changed here, pic(id) -> Blob, putPic(id, blob or null) };
 * list, get and apply must answer at once, from what is on screen. remote: { pull(since) -> rows, put(kind, id, data, was) -> { saved, rev, data }, mark(blob) -> short name for what is in it,
 * salt() -> something new each time, upload(id, v, blob), download(id, v) -> Blob, remove(id, v) }. keep(state) saves the state. Throws when the connection fails; the next round picks up from there.
 */
export async function syncOnce({ state: S, local, remote, keep }) {
  const incoming = ({ kind, id, data, rev }) => {
    const k = at(kind, id), d = S.docs[k]; if (d && rev <= d.rev) return; if (kind === 'pic') { S.docs[k] = { rev, base: data }; return; }
    const mine = local.get(kind, id), base = d?.base ?? undefined; S.docs[k] = { rev, base: data };
    if (S.gone[k]) { if (data === null) delete S.gone[k]; else if (!same(data, base)) { delete S.gone[k]; local.apply(kind, id, copy(data)); } return; }   // removed here, but changed elsewhere since: it comes back
    if (data === null) { if (mine !== undefined && same(mine, base)) local.apply(kind, id, null); return; }                                             // removed elsewhere; stays if it was changed here
    const next = mine === undefined ? data : merge(base, mine, data); if (!same(next, mine)) local.apply(kind, id, copy(next));
  };
  const pull = async () => { const rows = await remote.pull(S.since); for (const r of rows) { incoming(r); S.since = Math.max(S.since, r.rev); } if (rows.length) await keep(S); };
  /** Saves one item, taking in what another device saved meanwhile. now() is asked again after each try. */
  const push = async (kind, id, now) => {
    const k = at(kind, id); for (let i = 0; i < 6; i++) { const data = copy(now()), d = S.docs[k]; if (data === undefined || (d ? same(d.base, data) : data === null)) return; const r = await remote.put(kind, id, data, d?.rev ?? 0); if (r.saved) { S.docs[k] = { rev: r.rev, base: data }; if (data === null) delete S.gone[k]; await keep(S); return; } incoming({ kind, id, data: r.data, rev: r.rev }); await keep(S); }
  };
  await pull();
  // homes before their photos, so a photo in the account always has a home that uses it
  for (const { kind, id } of local.list()) await push(kind, id, () => local.get(kind, id));
  for (const k of Object.keys(S.gone)) { const [kind, id] = split(k); if (!S.docs[k]) { delete S.gone[k]; continue; } await push(kind, id, () => (S.gone[k] ? null : undefined)); delete S.gone[k]; }
  await keep(S);

  const need = local.needs(); let missing = 0;
  for (const id of need) {
    const k = at('pic', id), base = S.docs[k]?.base; if (base && S.pics[id] === base.v) continue; const n = local.turn(id), blob = await local.pic(id), calm = () => local.turn(id) === n; // calm: the photo wasn't changed meanwhile
    if (blob && (!S.pics[id] || !base)) { // new or changed here
      // every upload gets a name of its own: with the same name, a device clearing away the old file could hit one that was just put back
      const m = await remote.mark(blob); let v = base?.v;
      if (v?.split('.')[0] !== m) { v = `${m}.${remote.salt()}`; await remote.upload(id, v, blob); await push('pic', id, () => ({ v, type: blob.type, size: blob.size })); if (base) await remote.remove(id, base.v); }
      if (calm()) S.pics[id] = v; await keep(S);
    } else if (base) { const got = await remote.download(id, base.v); if (got && calm()) { S.pics[id] = base.v; await local.putPic(id, got); await keep(S); /* in this order, so a change made during the write still counts as one */ } else if (!got) missing++; } else if (!blob) missing++;
  }
  // photos no home uses any more
  const still = local.needs(); for (const k of Object.keys(S.docs)) { const [kind, id] = split(k), base = S.docs[k].base; if (kind !== 'pic' || still.has(id)) continue; if (base) { await push('pic', id, () => null); if (!S.docs[k].base) await remote.remove(id, base.v); } delete S.pics[id]; }
  await keep(S); return { missing };
}
/** Whether anything here hasn't reached the account yet. */
export const behind = (S, local) => Object.keys(S.gone).length > 0 || local.list().some(({ kind, id, data }) => !same(S.docs[at(kind, id)]?.base, data)) || [...local.needs()].some((id) => !S.pics[id]);
/** The stored photos the account still names. A connection that drops midway can leave others behind, which the page clears away later. */
export const named = (S) => new Set(Object.entries(S.docs).filter(([k, d]) => k.startsWith('pic/') && d.base).map(([k, d]) => `${k.slice(4)}-${d.base.v}`));
