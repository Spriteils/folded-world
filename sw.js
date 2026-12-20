// Service worker: офлайн-игра. Предзагрузка всего, что грузит index.html (tests/ не кэшируется).
// При изменении файлов игры увеличь CACHE_VERSION. Пути относительные (работает из подпапки).
'use strict';
var CACHE_VERSION = 'fw-v15';
var PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'styles/main.css',
  'src/board.js', 'src/folding.js', 'src/pathfinding.js', 'src/game.js', 'src/solver.js', 'src/codec.js', 'src/levels.js', 'src/dailyPool.js',
  'src/storage.js', 'src/platform.js', 'src/i18n.js', 'src/levelManager.js', 'src/daily.js', 'src/outfits.js', 'src/share.js', 'src/editor.js', 'src/themes.js', 'src/scenery.js', 'src/audio.js', 'src/animations.js',
  'src/renderer.js', 'src/ui.js', 'src/tutorial.js', 'src/screens.js', 'src/main.js', 'src/pwa.js',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png',
  'assets/icons/apple-touch-icon.png', 'assets/icons/favicon-32.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE_VERSION).then(function (c) { return c.addAll(PRECACHE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE_VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// кэш сразу, обновление в фоне (stale-while-revalidate); навигация без сети -> index.html из кэша
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf('/tests/') >= 0) return;
  e.respondWith(
    caches.open(CACHE_VERSION).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(function () { return hit || (req.mode === 'navigate' ? cache.match('index.html') : undefined); });
        return hit || net;
      });
    })
  );
});
