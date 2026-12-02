// Offline cache for Pocket. Bump VERSION when files change.
const VERSION = 'pocket-v1';
const FILES = ['./', './index.html', './india.js', './auth.js', './firebase-config.js', './manifest.webmanifest', './pdf.min.mjs', './pdf.worker.min.mjs', './icon-180.png', './icon-192.png', './icon-512.png', './pocket-mark.svg'];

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
  if (req.method !== 'GET' || (u.origin !== location.origin && !(u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')))) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
