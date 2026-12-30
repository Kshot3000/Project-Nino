/** Search across every sample home. The rest of the site uses the same names in its links, so a search can move between them. */
export interface Home { place: string; town: string; i: number; street: string; price: number; beds: number; baths: number; sqft: number; near: [string, string, number][] }
export interface Filter { where?: string; min?: number; max?: number; beds?: number; baths?: number; sqft?: number; near?: string; type?: string; sort?: string }

/** Near the train means under 0.75 miles in a straight line. */
const NEAR = 0.75 * 1609.34;
export const slug = (s: string) => s.toLowerCase().replace(/ /g, '-');

export function matches(homes: Home[], f: Filter): Home[] {
  return homes.filter((h) =>
    (!f.where || h.place === f.where || slug(h.town) === f.where) && (!f.min || h.price >= f.min) && (!f.max || h.price <= f.max)
    && (!f.beds || h.beds >= f.beds) && (!f.baths || h.baths >= f.baths) && (!f.sqft || h.sqft >= f.sqft)
    && (f.near !== 'train' || h.near.some(([k, , m]) => k === 'Metra station' && m < NEAR)) && (!f.type || f.type === 'House'),
  ).sort((a, b) => { const k = f.sort?.endsWith('sqft') ? 'sqft' : 'price', up = f.sort?.startsWith('-') ? -1 : 1; return (a[k] - b[k]) * up; });
}

export function readFilter(p: URLSearchParams | Record<string, unknown>): Filter {
  const get = (k: string) => (p instanceof URLSearchParams ? p.get(k) : p[k]) ?? undefined, f: Filter = {};
  for (const k of ['min', 'max', 'beds', 'baths', 'sqft'] as const) { const n = Number(get(k)); if (get(k) !== undefined && Number.isFinite(n) && n > 0) f[k] = n; }
  for (const k of ['where', 'near', 'type', 'sort'] as const) { const v = get(k); if (typeof v === 'string' && v) f[k] = v; }
  return f;
}
