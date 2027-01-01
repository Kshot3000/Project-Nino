// Lets the realtor tools open with no signal. show/build.mjs fills in the two lines below and writes this file next to desk.html.
// The page itself always comes from the network when there is one, so nobody is stuck on an old version. To switch this off for everyone, publish an sw.js that unregisters itself.
const NAME = '__NAME__', FILES = __FILES__, SEEN = 'nino-seen';
const put = async (name, req, res) => { if (res.ok) (await caches.open(name)).put(req, res.clone()).catch(() => {}); return res; };
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('nino-desk-') && k !== NAME).map((k) => caches.delete(k))))));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url), here = new URL('./', self.location); if (req.method !== 'GET' || url.origin !== here.origin) return;
  const path = url.pathname.startsWith(here.pathname) ? url.pathname.slice(here.pathname.length) : '';
  if (req.mode === 'navigate') { if (path !== 'desk.html') return; const saved = () => caches.match('desk.html', { cacheName: NAME }); return e.respondWith(Promise.race([fetch(req), new Promise((_, no) => setTimeout(() => no(Error('slow')), 5000))]).then(async (r) => (r.ok ? r : (await saved()) ?? r), async () => (await saved()) ?? fetch(req))); }
  // names with a fingerprint never change; the sample's photos and the furniture are kept once seen
  if (path.startsWith('assets/')) return e.respondWith(caches.match(req, { cacheName: NAME }).then((r) => r ?? fetch(req)));
  if (/^(p|furniture)\//.test(path)) return e.respondWith(caches.match(req, { cacheName: SEEN }).then((r) => r ?? fetch(req).then((n) => put(SEEN, req, n))));
  if (url.pathname.endsWith('/data/records.json')) return e.respondWith(fetch(req).then((n) => put(SEEN, req, n), async () => (await caches.match(req, { cacheName: SEEN })) ?? Response.error()));
});
