// Service worker : toute l'app en cache, servie en cache d'abord, pour marcher hors ligne.
// À chaque mise à jour des fichiers, augmenter VERSION (et VERSION dans app.js).
const VERSION = 5;
const CACHE = 'garde-robe-v' + VERSION;

const FICHIERS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
  'app.js',
  'ui.js',
  'format.js',
  'db.js',
  'images.js',
  'dictionnaires.js',
  'csv.js',
  'suggestion.js',
  'meteo.js',
  'calculs.js',
  'sauvegarde.js',
  'vue-accueil.js',
  'vue-garde-robe.js',
  'vue-importer.js',
  'vue-parfums.js',
  'vue-tenues.js',
  'vue-compositeur.js',
  'vue-journal.js',
  'vue-bilan.js',
  'vue-reglages.js',
  'modele-vetements.csv',
  'modele-parfums.csv',
  'modele-tenues.csv',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'reload' contourne le cache HTTP de GitHub Pages (10 minutes)
      cache.addAll(FICHIERS.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms
      .filter((n) => n.startsWith('garde-robe-') && n !== CACHE)
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'ACTIVER') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation : toujours la coquille en cache
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./', { cacheName: CACHE }).then((r) => r || fetch(req)));
    return;
  }

  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});
