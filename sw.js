/* YA-FE Connect · fonctionnement hors connexion (coquille de l'appli) */
const CACHE = 'yafe-v3';
const FICHIERS = ['./', './index.html', './css/app.css', './css/polices.css', './css/polices/poppins-latin-400-normal.woff2', './css/polices/poppins-latin-700-normal.woff2',
  './css/polices/poppins-latin-800-italic.woff2', './js/config.js', './js/donnees.js', './js/app.js',
  './images/hero-sombre.webp', './images/hero-clair.webp', './images/logo-sombre.webp', './images/logo-clair.webp',
  './icons/icon-192.png', './icons/icon-512.png', './manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (contenus frais), cache en secours (pas de réseau au Palais des Congrès)
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // la base passe toujours par le réseau
  e.respondWith(
    fetch(e.request).then((r) => {
      if (!r.ok) return caches.match(e.request).then((c) => c || r);
      const copie = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copie));
      return r;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
