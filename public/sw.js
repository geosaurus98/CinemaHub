/* CinemaHub service worker: offline shell + cached metadata.
 * - Navigations: network first, fall back to the last cached page, then to the cached home shell.
 * - Static assets (/_next/static, icons): cache first.
 * - Provider data (/api/title, /api/availability, /api/person): stale-while-revalidate so previously viewed titles work offline.
 * Personal data lives in IndexedDB, not here, so this cache never holds anything private. */
const VERSION = 'v1';
const SHELL = `cinemahub-shell-${VERSION}`;
const DATA = `cinemahub-data-${VERSION}`;

self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/icon.svg'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, DATA].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (/^\/api\/(title|availability|person)\//.test(url.pathname)) {
    event.respondWith(caches.open(DATA).then(async (cache) => {
      const hit = await cache.match(req);
      const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.pathname.startsWith('/api/')) return; // search/trending/etc: always live, callers handle offline themselves

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); return res; })
      .catch(async () => (await caches.match(req)) || (await caches.match('/')) || new Response('Offline', { status: 503 })));
    return;
  }
  if (url.pathname.startsWith('/_next/static') || /\.(svg|png|ico|webmanifest|woff2?)$/.test(url.pathname)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); return res; })));
  }
});
