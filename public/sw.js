// Offline cache for the home-screen app.
// - hashed bundles (index-AbC123.js): cache-first, they never change
// - everything else (page, atlases, room data, fonts): network-first so an update never mixes new code
//   with last version's data; the cache is the offline fallback
const CACHE = 'tinyranger-__BUILD__';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const hashed = /-[A-Za-z0-9_-]{8,}\.(js|css)$/.test(new URL(req.url).pathname);
  if (!hashed) {
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((ca) => ca.put(req, c)); } return r; }).catch(() => caches.match(req)));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then((ca) => ca.put(req, c)); }
    return r;
  })));
});
