// Service worker: guarda la app para que abra sin internet.
// Al publicar cambios, subir VERSION para que los equipos tomen la versión nueva.
const VERSION = 'chiripa-v6';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/util.js',
  'js/rng.js',
  'js/store.js',
  'js/sound.js',
  'js/confetti.js',
  'js/wheel.js',
  'js/dice.js',
  'js/dice-render.js',
  'js/geometry.js',
  'js/materials.js',
  'js/dice-skin.js',
  'js/fiesta.js',
  'js/numbers.js',
  'js/coin.js',
  'js/coin-art.js',
  'js/shuffle.js',
  'js/lots.js',
  'assets/favicon.svg',
  'assets/fonts/bricolage-var.woff2',
  'assets/fonts/cinzel-var.woff2',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero la red (para ver cambios), y si no hay internet, lo guardado.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
