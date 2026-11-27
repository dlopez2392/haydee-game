/*
 * MELTCUBE service worker: makes the game installable and playable offline.
 *
 * Strategy:
 *   - The page itself: network first, falling back to the cached copy when offline,
 *     so a new release is picked up as soon as there is a connection.
 *   - Everything else on this origin (hashed scripts, models, worlds): cache first.
 *     Worlds are cached the first time they are played, so they stay lazy-loaded.
 */
const CACHE = 'meltcube-v1';
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './assets/blobs.glb', './assets/core.glb'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const store = (response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  };
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(store)
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./'))),
    );
    return;
  }
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then(store)));
});
