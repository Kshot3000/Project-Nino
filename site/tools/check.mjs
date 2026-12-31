// Opens the built site on phone and desktop sizes: broken links, script errors, sideways scroll. Usage: node site/tools/check.mjs <base url> [shot dir]
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright'), [base, shots] = process.argv.slice(2), root = 'dist-site'; let bad = 0; const fail = (...m) => { bad++; console.log('FAIL', ...m); };
const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.html') && !f.startsWith('explore') && f !== '404.html');
for (const f of files) { const html = readFileSync(join(root, f), 'utf8'); for (const [, u] of html.matchAll(/(?:href|src|data-src)="([^"#?]+)[^"]*"/g)) if (!/^(https?|mailto|tel|data|sms):?/.test(u) && !existsSync(normalize(join(root, dirname(f), u)))) fail(f, '->', u); }
console.log(files.length, 'pages, links checked');
const one = ['index', 'search-homes', 'homes/winston-park-0', 'communities', 'towns/palatine', 'neighborhoods/winston-park', 'buy', 'sell', 'home-value', 'recently-sold', 'market-intelligence', 'about', 'client-stories', 'resources-faq', 'contact', 'privacy', 'listing-pitch', 'pitch', ...files.filter((f) => f.startsWith('articles')).slice(0, 1).map((f) => f.replace('.html', ''))];
const b = await chromium.launch();
await Promise.all([[390, 844, 'phone'], [1360, 850, 'wide'], [720, 900, 'pane']].map(async ([width, height, tag]) => {
  const p = await b.newPage({ viewport: { width, height } }); let at = ''; p.on('pageerror', (e) => fail(tag, at, e.message));
  for (at of one) { await p.goto(`${base}${at}.html`, { waitUntil: 'load' }); const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 2 && !e.closest('.shelf,.scroll,.hero img')).slice(0, 3).map((e) => e.tagName + '.' + e.className)]); if (w[0] > w[1]) fail(tag, at, 'scrolls sideways', w[2]); if (shots && tag !== 'pane') { await p.evaluate(() => document.querySelectorAll('img').forEach((i) => (i.loading = 'eager'))); await p.waitForTimeout(250); await p.screenshot({ path: `${shots}/${tag}-${at.replace('/', '_')}.jpg`, type: 'jpeg', quality: 70, fullPage: true }); } }
}));
await b.close(); console.log(bad ? `${bad} problems` : 'all good'); process.exit(bad ? 1 : 0);
