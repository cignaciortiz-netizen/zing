// Red primero (para recibir actualizaciones) y caché como respaldo sin conexión.
const CACHE = 'zing-v5';
const FILES = ['./', 'index.html', 'css/styles.css', 'icon.svg', 'manifest.webmanifest',
  'js/app.js', 'js/audio.js', 'js/coach.js', 'js/hold.js', 'js/levels.js', 'js/music.js', 'js/pitch.js', 'js/progress.js', 'js/scoring.js', 'js/timbre.js', 'js/wake.js'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request)),
  );
});
