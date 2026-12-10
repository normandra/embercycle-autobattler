const CACHE_NAME = 'embercycle-v14';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './vendor/phaser.min.js',
  './src/main.js',
  './src/config/balance.js',
  './src/engine/rng.js',
  './src/engine/cardMath.js',
  './src/engine/combat.js',
  './src/engine/mapGen.js',
  './src/engine/runState.js',
  './src/audio/sfx.js',
  './src/game/phaserEngine.js',
  './src/ui/styles.css',
  './src/ui/icons.js',
  './src/ui/burnFxCanvas.js',
  './src/ui/cardView.js',
  './src/ui/renderer.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/img/title-bg.jpg',
  './assets/img/hero.jpg',
  './assets/img/arena-bg.jpg',
  './assets/img/ui-burned-scroll.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  const url = new URL(request.url);
  const isMedia = url.pathname.includes('/assets/') || url.pathname.includes('/vendor/');

  if (isMedia) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
