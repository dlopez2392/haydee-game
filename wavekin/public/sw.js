// Play offline: serve from cache, refresh in the background.
const NAME = 'wavekin-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('wavekin-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(async (c) => {
    const hit = await c.match(e.request), net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    // the page itself comes from the network when there is one, so a new version is picked up at once
    if (e.request.mode === 'navigate') return net.catch(() => hit || Response.error());
    if (hit) { net.catch(() => undefined); return hit; } return net;
  }));
});
