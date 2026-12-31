// Offline cache for Pocket. Bump VERSION when files change.
const VERSION = 'pocket-v239'; // v164 was used by the sync fix before build 164; a new name so phones refresh
const FILES = ['./', './index.html', './boot.js', './start.js', './mask.js', './splash.js', './app.js', './online.js', './welcome.js', './stack.js', './india.js', './gold.js', './sim.js', './contacts.js', './budui.js', './family.js', './count.js', './insight.js', './watch.js', './auth.js', './vault.js', './lock.js', './firebase-config.js', './manifest.webmanifest', './pdf.min.mjs', './pdf-lib.min.mjs', './pdf.worker.min.mjs', './icon-180.png', './icon-192.png', './icon-512.png', './pocket-mark.svg', './fonts/Inter.ttf', './fonts/Gelasio.ttf', './logos/mark/enbd.png', './logos/mark/indianbank.png', './logos/mark/visa.png', './logos/mark/rupay.png', './logos/mark/tamara.png', './tabby.js', './xlsx.js', './banks.js', './uppill.js', './touchfx.js', './i18n.js', './world.js', './instal.js', './passes.js', './extras.js', './names.js', './notify.js', './same.js', './guest.js', './famshare.js', './member.html', './member.js', './logos/mark/tabby.png', './logos/in/banks.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Serve from cache straight away, refresh the cache in the background.
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  // Our own files, plus the Firebase sign-in library so the app still opens offline.
  if (req.method !== 'GET' || (u.origin !== location.origin && !((u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com'))) return;
  // Saved copy first, so Pocket opens at once even on slow mobile data. A new build comes through a new VERSION: iPhone
  // fetches sw.js on every opening, the new worker saves every file afresh (install), takes over, and the page reloads once.
  // A file not saved yet (a bank logo, a launch picture) is fetched once and kept. Offline, the saved copy is all there is.
  e.respondWith(caches.open(VERSION).then(async cache => {
    // every address opens Pocket (index.html), except a page of its own (member.html: a family member's phone)
    const key = req.mode === 'navigate' && !/\/(?!index\.html$)[^/]+\.html$/.test(u.pathname) ? './index.html' : req;
    const hit = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    try { const res = await fetch(req); if (res.ok) await cache.put(key, res.clone()); return res; }
    catch (err) { return (await cache.match(key, { ignoreSearch: true })) || Response.error(); }
  }));
});
