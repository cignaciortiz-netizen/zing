// Red primero (para recibir actualizaciones) y caché como respaldo sin conexión.
const CACHE = 'zing-v9';
const FILES = ['./', 'index.html', 'css/styles.css', 'icon.svg', 'manifest.webmanifest',
  'js/app.js', 'js/audio.js', 'js/coach.js', 'js/daily.js', 'js/hold.js', 'js/intervals.js', 'js/levels.js', 'js/music.js', 'js/pitch.js', 'js/progress.js', 'js/scoring.js', 'js/timbre.js', 'js/vibrato.js', 'js/wake.js', 'js/warmup.js'];

// 'reload' y 'no-cache' evitan quedarse con la copia vieja que guarda el navegador.
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('zing-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()),
));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
