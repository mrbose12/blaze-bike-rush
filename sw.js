const CACHE_NAME = 'blaze-bike-rush-v3';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-512.png',
  './css/style.css',
  './js/config.js',
  './js/audio.js',
  './js/render.js',
  './js/showroom3d.js',
  './js/multiplayer.js',
  './js/game.js',
  './audio/bgm.mp3',
  './audio/menu_bgm.mp3',
  './audio/busted.mp3',
  './audio/coin.mp3',
  './audio/crash.mp3',
  './audio/finish.mp3',
  './audio/horn.mp3',
  './audio/kick.mp3',
  './audio/laugh.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.all(
        CORE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      );
    })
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
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isSameOrigin = url.origin === self.location.origin;

  // 1. Cache-First for audio & icons so playback never stutters on mobile networks
  if (
    url.pathname.endsWith('.mp3') ||
    url.pathname.includes('/audio/') ||
    url.pathname.endsWith('icon-512.png')
  ) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // 2. Network-First with HTTP cache bypass (no-cache) for same-origin HTML/JS/CSS
  // Ensures GitHub Pages updates arrive immediately without manual cache clearing
  if (isSameOrigin) {
    const freshReq = new Request(event.request, { cache: 'no-cache' });
    event.respondWith(
      fetch(freshReq)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  // 3. Default Network-First for external CDNs (Tailwind, Fonts, Three.js)
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
