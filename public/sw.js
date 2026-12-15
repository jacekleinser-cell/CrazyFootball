// CRAZYFOOTBALL Service Worker - Self-Unregister & Cache Purge
// Permanently unregisters any legacy service workers and purges all CacheStorage
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});

self.addEventListener('fetch', (event) => {
  // Always passthrough to network directly without caching
  event.respondWith(fetch(event.request));
});
