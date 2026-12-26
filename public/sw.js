// Offline shell: precache the app, network-first for everything else on this origin (never the API).
const CACHE = 'slappy-v1';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png',
  'fonts/PixelifySans.woff2', 'js/a11y.js', 'js/api.js', 'js/audio.js', 'js/game.js', 'js/ghost.js', 'js/i18n.js', 'js/main.js',
  'js/pixel.js', 'js/pow.js', 'js/pow-worker.js', 'js/render.js', 'js/settings.js', 'js/share.js', 'js/stats.js', 'js/tutorial.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /\/(api\/|health$)/.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
