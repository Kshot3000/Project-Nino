// Takes the site's pictures from the 3D explorer. Usage: node site/tools/capture.mjs <base url> <raw dir> <place>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [base, raw, id, only] = process.argv.slice(2), out = 'site/public/img/homes';
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.setDefaultTimeout(150000);
p.on('pageerror', (e) => console.error(id, e.message));
await p.goto(`${base}?test&fixed&q=high#${id}`);
await p.waitForFunction(() => document.querySelectorAll('.card canvas').length >= 9);
const cards = await p.$$eval('.card canvas', (cs) => cs.map((c) => c.toDataURL('image/webp', 0.82)));
cards.forEach((c, i) => writeFileSync(`${out}/${id}-${i}.webp`, Buffer.from(c.split(',')[1], 'base64')));
console.log(id, 'cards', cards.length);
await p.addStyleTag({ content: 'header,#panel,#dock,#go,#labels,#toast,#tip,footer,#load{display:none!important}' });
const wide = async (name) => { await p.setViewportSize({ width: 1600, height: 900 }); await p.waitForTimeout(6000); await p.screenshot({ path: `${raw}/${id}-${name}.jpg`, quality: 92, type: 'jpeg', timeout: 90000 }); await p.setViewportSize({ width: 640, height: 360 }); console.log(id, name); };
const fly = (dist, pitch, yaw, hour) => p.evaluate(async ([d, pi, y, h]) => { app.setHour(h); const t = app.place.data; await app.rig.flyTo({ x: t.x, z: t.z, dist: d, yaw: y, pitch: pi }, 0.1); }, [dist, pitch, yaw, hour]);
if (only !== 'street') { await fly(330, -0.3, 0.35, 17.6); await wide('air'); }
// A low view over one block, turned to where the trees hide the least
await p.evaluate(async () => { app.setHour(17.3); const t = app.place, d = t.data, l = d.listings[1], o = d.buildings[l.b], x = d.x + o.x, z = d.z + o.z; let yaw = 0, top = -1e9; for (let a = 0; a < 6.28; a += 0.2) { const v = t.clearance(x + Math.sin(a) * 75, z + Math.cos(a) * 75, x, z) + Math.cos(a - o.r) * 2; if (v > top) { top = v; yaw = a; } } await app.rig.flyTo({ x, z, dist: 95, yaw, pitch: -0.24 }, 0.1); }); await wide('street');
if (id === 'winston-park' && only !== 'street') { await p.evaluate(() => { app.setHour(15); app.openInside(0, 1); }); await p.waitForTimeout(9000); await wide('inside'); }
await b.close();
