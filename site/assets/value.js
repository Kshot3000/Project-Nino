'use strict';
/**
 * Price range for a home from recorded sales of similar homes close by. Shared by the pages and by site/tools/backtest.mjs.
 * A record is [address, place, year built, size, bedrooms, baths, style, x, z, [[month, price], ...]].
 */
{
  const GROWTH = 0.06, YEARS = 3, months = (s) => +s.slice(0, 4) * 12 + +s.slice(5, 7);
  const cut = (list, p) => { const s = [...list].sort((a, b) => a - b), i = (s.length - 1) * p, f = Math.floor(i); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (i - f); };
  /** Closest homes of similar size that sold in the three years before `now` (a month number). */
  const similar = (home, homes, now, count = 12) => homes.map((o) => ({ o, sale: o[9].find((s) => months(s[0]) <= now) })).filter(({ o, sale }) => o[0] !== home[0] && o[1] === home[1] && sale && sale[1] > 1e5 && months(sale[0]) >= now - YEARS * 12 && (!home[3] || (o[3] && Math.abs(o[3] - home[3]) / home[3] < 0.25)))
    .map((c) => ({ ...c, far: Math.hypot(c.o[7] - home[7], c.o[8] - home[8]) })).sort((a, b) => a.far - b.far).slice(0, count);
  /** Each sale brought to today's prices and this home's size, then the range without the extremes. */
  const range = (home, list, now) => { if (list.length < 4) return null; const v = list.map(({ o, sale }) => sale[1] * (1 + (GROWTH * (now - months(sale[0]))) / 12) * (home[3] && o[3] ? Math.sqrt(home[3] / o[3]) : 1)), r = (n) => Math.round(n / 5000) * 5000; return { low: r(cut(v, 0.15)), mid: r(cut(v, 0.5)), high: r(cut(v, 0.85)) }; };
  globalThis.homeValue = { similar, range, months, GROWTH, YEARS };
}
