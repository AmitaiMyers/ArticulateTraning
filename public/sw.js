// Service worker: makes the app installable and usable offline.
// App files: network first (always fresh when the server is up), cache as the offline fallback.
// /api requests are never cached; the app's outbox handles offline writes.

const CACHE = 'articulate-v2';
const APP_SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/config.js',
  'js/platform.js',
  'js/settings.js',
  'js/sync.js',
  'js/speech.js',
  'js/ui.js',
  'js/capture.js',
  'js/shared/content.js',
  'js/shared/analysis.js',
  'js/shared/stats.js',
  'js/shared/mutations.js',
  'js/shared/sync-url.js',
  'js/views/common.js',
  'js/views/home.js',
  'js/views/shadow.js',
  'js/views/bluf.js',
  'js/views/duck.js',
  'js/views/vault.js',
  'js/views/progress.js',
  'js/views/session.js',
  'js/views/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  const response = await fetch(request).catch(() => null);
  if (response !== null && response.ok) {
    cache.put(request, response.clone());
    return response;
  }
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached !== undefined) return cached;
  // Offline and never cached: for page loads fall back to the app shell.
  if (request.mode === 'navigate') return cache.match('index.html');
  return response ?? Response.error();
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const isAppFile = event.request.method === 'GET' && url.origin === self.location.origin && !url.pathname.startsWith('/api/');
  if (isAppFile) event.respondWith(networkFirst(event.request));
});
