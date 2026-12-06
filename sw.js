// Switchback service worker: keeps the whole app usable with no signal.
const VERSION = 'ce910dbe17';
const ASSETS = [
  './',
  './css/app.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon.svg',
  './index.html',
  './js/app.js',
  './js/backup.js',
  './js/badgeart.js',
  './js/components.js',
  './js/data/mustsees.js',
  './js/data/parks.js',
  './js/data/regions.js',
  './js/db.js',
  './js/forms.js',
  './js/geo.js',
  './js/mapcore.js',
  './js/news.js',
  './js/photostore.js',
  './js/poi.js',
  './js/settings.js',
  './js/stats.js',
  './js/ui.js',
  './js/views/badges.js',
  './js/views/home.js',
  './js/views/journal.js',
  './js/views/map.js',
  './js/views/money.js',
  './js/views/news.js',
  './js/views/photos.js',
  './js/views/settings.js',
  './js/views/trips.js',
  './js/views/van.js',
  './js/weather.js',
  './manifest.webmanifest',
  './vendor/fonts/fraunces-italic.woff2',
  './vendor/fonts/fraunces.woff2',
  './vendor/fonts/karla-italic.woff2',
  './vendor/fonts/karla.woff2',
  './vendor/fonts/shrikhand.woff2',
  './vendor/glyphs/Noto Sans Regular/0-255.pbf',
  './vendor/glyphs/Noto Sans Regular/1024-1279.pbf',
  './vendor/glyphs/Noto Sans Regular/256-511.pbf',
  './vendor/glyphs/Noto Sans Regular/512-767.pbf',
  './vendor/glyphs/Noto Sans Regular/65024-65279.pbf',
  './vendor/glyphs/Noto Sans Regular/768-1023.pbf',
  './vendor/glyphs/Noto Sans Regular/7680-7935.pbf',
  './vendor/glyphs/Noto Sans Regular/8192-8447.pbf',
  './vendor/glyphs/Noto Sans Regular/8448-8703.pbf',
  './vendor/glyphs/Noto Sans Regular/8704-8959.pbf',
  './vendor/glyphs/Noto Sans Regular/9472-9727.pbf',
  './vendor/glyphs/Noto Sans Regular/9728-9983.pbf',
  './vendor/maplibre/maplibre-gl-worker.mjs',
  './vendor/maplibre/maplibre-gl.css',
  './vendor/maplibre/maplibre-gl.mjs',
  './vendor/pmtiles.js',
  './vendor/protomaps-basemaps.js',
];
const SHELL = 'switchback-shell-' + VERSION;
const EMPTY_PBF = new Uint8Array(0);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('switchback-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;            // APIs go straight to the network
  if (url.pathname.includes('/data/news/')) return;       // the app stores bulletins itself
  if (url.pathname.includes('/vendor/glyphs/')) {         // missing glyph ranges -> blank, not an error
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => r.ok ? r : new Response(EMPTY_PBF)).catch(() => new Response(EMPTY_PBF))));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(SHELL).then(cc => cc.put('./', c)); return r; }).catch(() => caches.match('./')));
    return;
  }
  // cache first, refresh in the background so the next launch gets updates
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(SHELL).then(cc => cc.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
