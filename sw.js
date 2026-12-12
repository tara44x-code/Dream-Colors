// Dream Colors — service worker (works offline after the first visit)
// Change VERSION whenever you publish a new version of the app files.
const VERSION = 'dc-v18';
const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/engine.js',
  'js/brushes.js',
  'js/packs.js',
  'js/store.js',
  'js/i18n.js',
  'js/lineart.js',
  'js/numbers.js',
  'js/effects.js',
  'js/stickers.js',
  'js/colorpicker.js',
  'js/pdf.js',
  'js/updater.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'packs/index.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Pack lists and app code: network first so new drawings and updates show up, cache when offline
  const networkFirst = url.hostname === 'api.github.com' || url.pathname.endsWith('.json') || url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') || url.pathname.endsWith('.html') || url.pathname.endsWith('/');

  if (networkFirst) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        }
        // e.g. GitHub API rate limit: fall back to the last good copy
        return caches.match(req).then((r) => r || res);
      }).catch(() => caches.match(req, { ignoreSearch: url.hostname !== 'api.github.com' })
        .then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
    );
    return;
  }

  // Images, fonts: cache first, refresh in the background
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
