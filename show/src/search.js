// Plain-word search over the example homes. shared/ask.js reads the numbers; the words left over are matched to what each home has.
import { read } from '../../shared/ask.js';
const ALSO = { bright: 'light', sunny: 'sun', sunlight: 'sun', backyard: 'yard', outdoors: 'outside', outdoor: 'outside', office: 'study', desk: 'study', scenery: 'view', cosy: 'cozy', character: 'character', historical: 'historic', cooking: 'kitchen', cook: 'kitchen', woodstove: 'stove', hardwood: 'wood', cheap: 'affordable', work: 'study', kids: 'yard', dog: 'yard' };
const KINDS = { condo: 'Condo', apartment: 'Condo', studio: 'Condo', loft: 'Loft', townhouse: 'Townhouse', townhome: 'Townhouse', cottage: 'Cottage' };
const usd = (n) => '$' + n.toLocaleString('en-US'), NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
export function search(q, homes) {
  const r = read(q, []), words = [...new Set(q.toLowerCase().match(/[a-z]+/g) ?? [])], vocab = new Set(homes.flatMap((h) => h.tags.split(' ')));
  const root = (w) => ALSO[w] ?? (vocab.has(w) ? w : vocab.has(w.replace(/s$/, '')) ? w.replace(/s$/, '') : null), feats = words.filter((w) => w !== 'big').map((w) => [w, root(w)]).filter(([, t]) => t), kind = words.map((w) => KINDS[w.replace(/s$/, '')]).find(Boolean), studio = /\bstudio\b/i.test(q);
  let out = homes.filter((h) => (r.beds == null || h.beds >= r.beds) && (r.baths == null || h.baths >= r.baths) && (r.min == null || h.price >= r.min) && (r.max == null || h.price <= r.max) && (r.sqft == null || h.sqft >= r.sqft) && (!kind || h.kind === kind) && (!studio || h.beds === 0));
  const has = (h) => feats.filter(([, t]) => ` ${h.tags} `.includes(` ${t} `)).length, all = out.filter((h) => has(h) === feats.length); if (all.length) out = all; else if (feats.length) out = [];
  if (r.sort || /\b(cheapest|lowest|least)\b/i.test(q)) out = [...out].sort((a, b) => a.price - b.price); if (/\b(biggest|largest)\b/i.test(q)) out = [...out].sort((a, b) => b.sqft - a.sqft); if (/\b(cheapest|biggest|largest)\b/i.test(q)) out = out.slice(0, 1);
  const got = [r.beds != null && `${r.beds}+ bedrooms`, r.baths != null && `${r.baths}+ bathrooms`, r.min != null && `over ${usd(r.min)}`, r.max != null && `under ${usd(r.max)}`, r.sqft != null && `${r.sqft.toLocaleString('en-US')}+ sq ft`, studio ? 'studio' : kind?.toLowerCase(), ...feats.map(([w]) => w)].filter(Boolean);
  const know = got.length || r.sort || /\b(cheapest|biggest|largest)\b/i.test(q);
  if (!know) return { homes, say: /\b(all|everything|every)\b/i.test(q) ? `Here are all ${NUM[homes.length]} homes.` : 'Try a number of bedrooms, a price, or something you love, like a fireplace or a view.' };
  const for_ = got.length ? ` for ${got.join(', ')}` : '';
  return { homes: out, say: out.length ? `${out.length === 1 ? 'One home' : `${NUM[out.length][0].toUpperCase()}${NUM[out.length].slice(1)} homes`}${got.length ? ` match${out.length === 1 ? 'es' : ''} ${got.join(', ')}` : ''}.` : `Nothing${for_} among these eight. Try a wider price or one wish fewer.` };
}
