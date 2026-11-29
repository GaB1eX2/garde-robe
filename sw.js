// Service worker : toute l'app en cache, servie en cache d'abord, pour marcher hors ligne.
// À chaque mise à jour des fichiers, augmenter VERSION (et VERSION dans app.js).
const VERSION = 1;
const CACHE = 'garde-robe-v' + VERSION;
const CACHE_OCR = 'garde-robe-ocr-1';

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
  'parser.js',
  'calculs.js',
  'sauvegarde.js',
  'pdf-texte.js',
  'ocr.js',
  'fragrantica.js',
  'vue-accueil.js',
  'vue-garde-robe.js',
  'vue-importer.js',
  'vue-parfums.js',
  'vue-tenues.js',
  'vue-compositeur.js',
  'vue-journal.js',
  'vue-bilan.js',
  'vue-reglages.js',
  'pdf.min.mjs',
  'pdf.worker.min.mjs',
];

// Fichiers de l'OCR : mis en cache seulement à leur premier usage
const OCR = /(tesseract[^/]*\.js|\.traineddata\.gz)$/;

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
      .filter((n) => n.startsWith('garde-robe-') && n !== CACHE && n !== CACHE_OCR)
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

  e.respondWith((async () => {
    const enCache = await caches.match(req, { ignoreSearch: true });
    if (enCache) return enCache;
    const reponse = await fetch(req);
    if (reponse.ok && OCR.test(url.pathname)) {
      const cache = await caches.open(CACHE_OCR);
      cache.put(req, reponse.clone());
    }
    return reponse;
  })());
});
