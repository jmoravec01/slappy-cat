// Offline shell: precache the app, network-first for everything else on this origin (never the API).
const CACHE = 'slappy-v2';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'favicon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'shared/sim.js', 'shared/maps.json', 'shared/skins.js', 'shared/daily.js', 'shared/achievements.js',
  'vendor/pixelfx/core/font.js', 'vendor/pixelfx/core/fx.js', 'vendor/pixelfx/core/color.js',
  'vendor/pixelfx/core/math.js', 'vendor/pixelfx/core/actor.js', 'vendor/pixelfx/core/painter.js',
  'vendor/pixelfx/fx/impacts/blunt-hit.js', 'vendor/pixelfx/fx/impacts/_lib.js', 'vendor/pixelfx/core/index.js',
  'vendor/pixelfx/core/chain.js', 'vendor/pixelfx/core/poses.js', 'vendor/pixelfx/core/rig.js',
  'vendor/pixelfx/core/act.js', 'vendor/pixelfx/core/scene.js', 'vendor/pixelfx/core/sim.js',
  'vendor/pixelfx/core/shapes.js', 'vendor/pixelfx/core/particles.js', 'vendor/pixelfx/fx/ui/confetti.js',
  'vendor/pixelfx/fx/impacts/crit-hit.js', 'vendor/pixelfx/fx/spawn/poof.js', 'vendor/pixelfx/fx/pickups/collect-burst.js',
  'vendor/pixelfx/fx/pickups/_lib.js', 'vendor/pixelfx/fx/explosions/cartoon-pow.js', 'vendor/pixelfx/fx/explosions/_lib.js',
  'sounds/sounds.json', 'sounds/slap.mp3', 'sounds/meow-up.mp3', 'sounds/meow-up2.mp3', 'sounds/meow-up3.mp3', 'sounds/meow-down.mp3', 'sounds/meow-down2.mp3',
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
  // ignoreVary: the server answers with Vary: Accept-Encoding, which hides precached files from module requests
  }).catch(() => caches.match(e.request, { ignoreVary: true })
    .then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
