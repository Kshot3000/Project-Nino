// Brings two copies of the same thing together: what this device has, what the account has, and the last copy both agreed on.
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v), key = (v) => (plain(v) ? v.id ?? v.to : undefined), keyed = (a) => a.every((v) => typeof key(v) === 'string') && new Set(a.map(key)).size === a.length, simple = (a) => a.every((v) => typeof v !== 'object');
/** Whether two values hold the same, whatever the order of their fields. A field set to undefined counts as missing. */
export function same(a, b) {
  if (a === b) return true; if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i])); if (!plain(a) || !plain(b)) return false;
  const A = Object.keys(a).filter((k) => a[k] !== undefined), B = Object.keys(b).filter((k) => b[k] !== undefined); return A.length === B.length && A.every((k) => k in b && same(a[k], b[k]));
}
/**
 * Keeps the changes of both sides. Where both changed the very same field, mine stays. People, offers and photos are matched by id, so a visitor who signed in on
 * the tablet and a price typed on the phone both survive. Something removed on one side stays only if the other side changed it since.
 */
export function merge(base, mine, theirs) {
  if (same(mine, theirs) || same(base, theirs)) return mine; if (same(base, mine) || (base === undefined && (mine === '' || mine == null))) return theirs;
  if (plain(mine) && plain(theirs)) { const b = plain(base) ? base : {}, out = {}; for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) { const v = merge(b[k], mine[k], theirs[k]); if (v !== undefined) out[k] = v; } return out; }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [];
    if (keyed(mine) && keyed(theirs) && keyed(b)) {
      const by = (a) => new Map(a.map((v) => [key(v), v])), B = by(b), T = by(theirs), M = by(mine), out = [];
      for (const v of mine) { const k = key(v); if (T.has(k)) out.push(merge(B.get(k), v, T.get(k))); else if (!B.has(k) || !same(B.get(k), v)) out.push(v); }
      for (const v of theirs) { const k = key(v); if (!M.has(k) && (!B.has(k) || !same(B.get(k), v))) out.push(v); } return out;
    }
    if (simple(mine) && simple(theirs) && simple(b)) return [...mine.filter((v) => theirs.includes(v) || !b.includes(v)), ...theirs.filter((v) => !mine.includes(v) && !b.includes(v))];
  }
  return mine;
}
/** Makes target hold what value holds, keeping the same objects, because the page on screen still points at them. */
export function patch(target, value) {
  const fit = (old, v) => (plain(old) && plain(v)) || (Array.isArray(old) && Array.isArray(v)) ? patch(old, v) : structuredClone(v);
  if (Array.isArray(target)) { const by = new Map(target.filter((v) => key(v)).map((v) => [key(v), v])); target.splice(0, target.length, ...value.map((v) => fit(by.get(key(v)), v))); return target; }
  for (const k of Object.keys(target)) if (value[k] === undefined) delete target[k]; for (const k of Object.keys(value)) if (value[k] !== undefined) target[k] = fit(target[k], value[k]); return target;
}
