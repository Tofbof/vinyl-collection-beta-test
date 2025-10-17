const STATIC_CACHE = 'vinyls-static-cache-v1';
const DATA_CACHE = 'vinyls-data-cache-v1';
const MAX_DATA_CACHE_ITEMS = 200; // limit stored items

const APP_SHELL = [
  '/',
  '/index.html',
  '/src/main.jsx',
  '/src/App.jsx',
  '/src/styles.css',
  '/manifest.json'
];

self.addEventListener('install', (evt) => {
  evt.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(APP_SHELL);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (evt) => {
  evt.waitUntil(self.clients.claim());
});

// helper to trim cache size
async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await cache.delete(keys[0]);
  }
}

self.addEventListener('fetch', (evt) => {
  const req = evt.request;
  const url = new URL(req.url);

  // API requests to Discogs - network first, fallback to cache
  if (url.hostname.includes('api.discogs.com')) {
    evt.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        try {
          const response = await fetch(req);
          if (response && response.status === 200) {
            cache.put(req, response.clone());
            trimCache(DATA_CACHE, MAX_DATA_CACHE_ITEMS);
          }
          return response;
        } catch (err) {
          const cached = await cache.match(req);
          if (cached) return cached;
          return new Response(JSON.stringify({ results: [] }), {
            headers: { 'Content-Type': 'application/json' }
          });
        }
      })
    );
    return;
  }

  // images - cache first
  if (req.destination === 'image' || /\.(png|jpg|jpeg|webp|svg)$/.test(url.pathname)) {
    evt.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const response = await fetch(req);
          if (response && response.status === 200) {
            cache.put(req, response.clone());
            trimCache(DATA_CACHE, MAX_DATA_CACHE_ITEMS);
          }
          return response;
        } catch (err) {
          // fallback to a tiny placeholder response
          return new Response('', { status: 404 });
        }
      })
    );
    return;
  }

  // app shell - cache first
  evt.respondWith(
    caches.match(req).then((cached) => {
      return cached || fetch(req).then((res) => {
        return caches.open(STATIC_CACHE).then((cache) => {
          try { cache.put(req, res.clone()); } catch(e){}
          return res;
        });
      }).catch(()=>caches.match('/index.html'))
    })
  );
});
