// Serves the app's own files from a cache so it opens without a connection,
// and refreshes that cache in the background so the next open gets updates.
// It answers only same-origin GET requests for the app's files; the roster
// itself lives in IndexedDB and never passes through here.

const CACHE = 'shifts-app';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.json', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'js/app.js', 'js/dates.js', 'js/roster.js', 'js/store.js', 'js/demo.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(event.request, { ignoreSearch: true });
      // reload skips the browser's own copy, which it may reuse for days. Asked for
      // by address: Chromium can answer event.request from a page request it sent
      // itself, which leaves an old page with new scripts.
      const fresh = fetch(new Request(event.request.url, { cache: 'reload' }))
        .then((response) => {
          if (response.ok) cache.put(event.request, response.clone());
          return response;
        });
      if (cached) {
        event.waitUntil(fresh.catch(() => undefined));
        return cached;
      }
      return fresh;
    }),
  );
});
