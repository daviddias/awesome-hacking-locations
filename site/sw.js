// Filled in by scripts/build-site.mjs from the built files.
const VERSION = '__VERSION__';
const ASSETS = ['__ASSETS__'];

const PREFIX = 'hackplaces-';
const CACHE = PREFIX + VERSION;
const TIMEOUT = 4000;
const scope = new URL(self.registration.scope);
const assetUrl = (path) => new URL(path, scope).href;
const INDEX = assetUrl('index.html');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((path) => new Request(assetUrl(path), { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first, so a new deploy shows up on the next load. The cache is the offline fallback.
async function networkFirst(request, key) {
  const cache = await caches.open(CACHE);
  const network = fetch(request, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok && response.type === 'basic') await cache.put(key, response.clone());
    return response;
  });
  network.catch(() => {});
  const cached = await cache.match(key);
  if (!cached) return network;
  let timer;
  const timeout = new Promise((resolve) => (timer = setTimeout(resolve, TIMEOUT, cached)));
  try {
    const response = await Promise.race([network, timeout]);
    return response.status >= 500 ? cached : response;
  } catch {
    return cached;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Leave other origins, such as map tiles, to the browser.
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  if (request.mode === 'navigate') {
    const path = url.pathname.slice(scope.pathname.length);
    if (path === '' || path === 'index.html') event.respondWith(networkFirst(request, INDEX));
    return;
  }
  url.search = '';
  event.respondWith(networkFirst(request, url.href));
});
