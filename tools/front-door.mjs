// Runs last, on the finished dist-site: the main address opens the new site (new/), and the Palatine site keeps all its pages, with its own front page at palatine.html.
// To put the Palatine page back on the main address, take this step out of .github/workflows/pages.yml.
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
const out = new URL('../dist-site/', import.meta.url), SITE = 'https://kshot3000.github.io/Project-Nino/', read = (f) => readFileSync(new URL(f, out), 'utf8');
if (!existsSync(new URL('new/desk.html', out)) || !existsSync(new URL('assets/site.css', out))) throw Error('Build both sites into dist-site first');
renameSync(new URL('index.html', out), new URL('palatine.html', out));
let n = 0; const walk = (dir) => { for (const e of readdirSync(new URL(dir, out), { withFileTypes: true })) { const f = dir + e.name; if (e.isDirectory()) { if (!/^(new|explore)$/.test(f)) walk(`${f}/`); continue; } if (!f.endsWith('.html')) continue; const was = read(f), now = was.replace(/href="((?:\.\.\/)*)index\.html(#[^"]*)?"/g, (_, up, at = '') => { n++; return `href="${up}palatine.html${at}"`; }); if (now !== was) writeFileSync(new URL(f, out), now); } }; walk('');
// links shared from the main address keep their picture and words
const tags = read('new/index.html').match(/<meta (?:property="og:|name="(?:description|twitter:|robots))[^>]*>/g).join(''), title = read('new/index.html').match(/<title>[^<]*<\/title>/)[0];
writeFileSync(new URL('index.html', out), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${title}${tags}<link rel="canonical" href="${SITE}new/"><script>location.replace('new/' + location.search + location.hash)</script><meta http-equiv="refresh" content="0;url=new/"></head><body><p><a href="new/">Open the site</a></p></body></html>`);
console.log(`front door: new/ on the main address, palatine.html with ${n} links moved`);
