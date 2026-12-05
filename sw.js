/* Offline support: the app's own files, fresh from the network when there is one, from the cache when there isn't.
   Rate requests go to their APIs untouched (the app keeps its own copy of the last rates). */
const CACHE = 'trip-planner-v4';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'assets/icon-192.png',
  'vendor/nova/tokens/nova.css', 'vendor/nova/tokens/light.js', 'vendor/nova/icons/icons.js', 'vendor/nova/face/eyes.js', 'vendor/nova/face/face.js',
  'vendor/nova/flags/co.svg', 'vendor/nova/flags/eu.svg', 'vendor/nova/flags/us.svg', 'vendor/nova/flags/gb.svg', 'vendor/nova/flags/ch.svg',
  'js/icons-extra.js', 'js/i18n.js', 'js/data.js', 'js/model.js', 'js/rates.js', 'js/store.js', 'js/morph.js', 'js/app.js',
  'fonts/jost-latin-500-normal.woff2', 'fonts/jost-latin-700-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))));
});
