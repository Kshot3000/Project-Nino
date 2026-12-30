// Homes in plain words: "3 bedrooms under $450K near the train". The reading itself is shared with the voice guide.
import { read } from '../../shared/ask.js';
import { homes } from './main.js';

const NEAR = 0.75 * 1609.34, k = (n) => (n >= 1e6 ? `$${+(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1000)}K`), KEYS = ['where', 'min', 'max', 'beds', 'baths', 'sqft', 'near', 'type', 'sort'];
const upper = (s) => s.slice(0, 1).toUpperCase() + s.slice(1);

/** The parts of a search, each with the words to show for it. */
export const parts = (f, places) => [
  ['beds', f.beds && `${f.beds} or more bedrooms`], ['baths', f.baths && `${f.baths} or more baths`], ['sqft', f.sqft && `${(+f.sqft).toLocaleString('en-US')} sq ft or more`], ['min', f.min && `from ${k(+f.min)}`], ['max', f.max && `up to ${k(+f.max)}`],
  ['near', f.near === 'train' && 'near the train'], ['where', f.where && `in ${places.find((p) => p[0] === f.where)?.[1] ?? f.where}`], ['type', f.type && f.type !== 'House' && `${f.type.toLowerCase()}s`],
].filter((p) => p[1]);

export function match(list, f) {
  const key = f.sort?.endsWith('sqft') ? 'sqft' : 'price', way = f.sort?.startsWith('-') ? -1 : 1;
  return list.filter((o) => (!f.where || o.hood === f.where || o.town === f.where) && (!f.min || o.price >= +f.min) && (!f.max || o.price <= +f.max) && (!f.beds || o.beds >= +f.beds) && (!f.baths || o.baths >= +f.baths) && (!f.sqft || o.sqft >= +f.sqft) && (f.near !== 'train' || (o.train > 0 && o.train < NEAR)) && (!f.type || f.type === 'House')).sort((a, b) => (a[key] - b[key]) * way);
}

/** Turns typed words into rows for the search box. Empty when they read like an address or a street. */
export async function answer(words) {
  const { places, list } = await homes(), cmd = read(words, places), first = document.body.dataset.first;
  switch (cmd.do) {
    case 'search': {
      const f = Object.fromEntries(KEYS.filter((x) => cmd[x]).map((x) => [x, cmd[x]])), found = match(list, f), said = upper(parts(f, places).map((p) => p[1]).join(', ')) || 'Everything for sale';
      if (!found.length) return [{ text: 'No homes match', sub: `${said}. Try a higher price or fewer wishes.`, href: 'search-homes.html' }];
      return [{ text: `See ${found.length} ${found.length === 1 ? 'home' : 'homes'}`, sub: said, found, said, href: `search-homes.html?${new URLSearchParams(f)}` }];
    }
    case 'worth': case 'sell': return [{ text: 'See what your street sold for', sub: 'Look up your address', href: 'home-value.html' }, { text: 'How selling works', sub: `With ${first}`, href: 'sell.html' }];
    case 'contact': return [{ text: `Write to ${first}`, sub: 'Opens the contact form', ask: true }];
    case 'fairhousing': return [{ text: 'We don’t rate areas or the people in them', sub: 'Fair housing rules say so. You can walk any street here and see what sold on it.', href: 'communities.html' }];
    case 'schools': return [{ text: 'We list nearby schools without rating them', sub: 'Every home shows the closest school and how far it is.', href: 'search-homes.html' }];
    case 'market': return [{ text: 'What buyers paid', sub: 'Middle prices for four towns', href: 'market-intelligence.html' }];
    case 'recent': return [{ text: 'What sold lately', sub: 'From Cook County records', href: 'recently-sold.html' }];
    default: return [];
  }
}
