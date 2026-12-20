// Offline cache for Pocket. Bump VERSION when files change.
const VERSION = 'pocket-v164.2'; // v164 was used by the sync fix before build 164; a new name so phones refresh
const FILES = ['./', './index.html', './india.js', './count.js', './insight.js', './watch.js', './auth.js', './lock.js', './firebase-config.js', './manifest.webmanifest', './pdf.min.mjs', './pdf-lib.min.mjs', './pdf.worker.min.mjs', './icon-180.png', './icon-192.png', './icon-512.png', './pocket-mark.svg', './fonts/Outfit.ttf', './cards/enbd-debit.webp', './cards/enbd-credit.webp', './cards/tabby.webp', './cards/tabby-card.webp', './cards/tabby-cash.webp', './cards/indian-bank.webp', './logos/mark/enbd.png', './logos/mark/indianbank.png', './logos/mark/visa.png', './logos/mark/rupay.png', './logos/mark/tamara.png', './tabby.js', './xlsx.js', './banks.js', './uppill.js', './touchfx.js', './i18n.js', './world.js', './instal.js', './passes.js', './extras.js', './names.js', './notify.js', './same.js', './guest.js', './logos/mark/tabby.png', './logos/in/banks.js'];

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
  // Network first, so updates show straight away; the saved copy is used when offline.
  // The big PDF reader files, the Firebase library and bank logos rarely change, so they come from the saved copy first
  // (a bank's logo is saved the first time one of your cards shows it).
  const cacheFirst = /pdf(\.worker)?\.min\.mjs$/.test(u.pathname) || /\/logos\/(in|mark)\/[a-z]+(-s)?\.png$/.test(u.pathname) || u.hostname === 'www.gstatic.com' || u.hostname === 'fonts.gstatic.com';
  e.respondWith(caches.open(VERSION).then(async cache => {
    const key = req.mode === 'navigate' ? './index.html' : req;
    if (cacheFirst) { const hit = await cache.match(req); if (hit) return hit; }
    try { const res = await fetch(req); if (res.ok) await cache.put(key, res.clone()); return res; }
    catch (err) { return (await cache.match(key, { ignoreSearch: true })) || Response.error(); }
  }));
});
