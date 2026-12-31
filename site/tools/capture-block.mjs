// Takes one large street picture of a chosen sample home per neighborhood, for page headers.
// Usage: node site/tools/capture-block.mjs <base url> <raw dir> <place:home> ...
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [base, raw, ...list] = process.argv.slice(2), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const item of list) {
  const [id, n] = item.split(':'), p = await b.newPage({ viewport: { width: 420, height: 240 } }); p.setDefaultTimeout(90000);
  // The explorer draws its cards 640 pixels wide; ask for header size instead
  await p.route('**/assets/*.js', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace('380:640', '380:1600') }); });
  await p.goto(`${base}?test&fixed&q=high#${id}`); await p.waitForFunction(() => document.querySelectorAll('.card canvas').length >= 9);
  const c = await p.$$eval('.card canvas', (cs, i) => cs[i].toDataURL('image/jpeg', 0.93), +n); writeFileSync(`${raw}/${id}-street.jpg`, Buffer.from(c.split(',')[1], 'base64')); console.log(item); await p.close();
}
await b.close();
