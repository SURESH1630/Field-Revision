// Cache one versioned application shell. Inspection data lives in IndexedDB.
const VERSION = 'field-revision-v1';
const HOME = '/offline.html';
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const page = await fetch(HOME, { cache: 'reload' });
      if (!page.ok) throw Error('Offline shell unavailable');
      const html = await page.clone().text();
      const bundles = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (m) => m[1]);
      if (!bundles.length) throw Error('Offline assets missing');
      const cache = await caches.open(VERSION);
      await cache.addAll([
        ...bundles,
        '/mark.svg',
        '/app.webmanifest',
        '/400Regular.woff',
        '/700Bold.woff',
      ]);
      await cache.put(HOME, page);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('field-revision-') && key !== VERSION) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (req.mode === 'navigate' && ['/', '/index.html', '/offline.html'].includes(url.pathname)) {
    event.respondWith(fetch(req).catch(() => caches.match(HOME)));
  } else if (
    url.pathname.startsWith('/assets/') ||
    ['/mark.svg', '/app.webmanifest', '/400Regular.woff', '/700Bold.woff'].includes(url.pathname)
  ) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
  }
});
