/* Odyssée Event-Connect · fonctionnement hors connexion (coquille de l'appli) */
const CACHE = 'odc-v121';
const FICHIERS = ['./', './index.html', './css/app.css', './css/polices.css', './css/polices/inter-latin.woff2',
  './js/config.js', './js/demarrage.js', './js/data.js', './js/parcours.js', './js/espaces.js', './js/organisateur.js', './js/admin.js', './js/course.js', './js/cartes.js', './js/communaute.js', './js/fil.js', './js/motdepasse.js', './js/creation.js', './js/rejoindre.js', './js/cadre.js', './js/placement.js', './js/app.js', './js/vendor/qrcode.min.js',
  './parcours/parcours-3km.gpx', './parcours/parcours-5km.gpx', './parcours/parcours-10km.gpx',
  './fonts/playfair-display-700.woff2', './fonts/playfair-display-700-italic.woff2', './fonts/inter-500.woff2', './fonts/inter-600.woff2', './fonts/inter-800.woff2', './images/logo-cmci.png',
  './images/hero-accueil.webp', './images/coureur-blanc.webp', './images/coureur-vert.webp', './images/coureur-blanc-petit.webp',
  './icons/icon-192.png', './icons/icon-512.png', './manifest.webmanifest'];
// Pas de préchargement du lecteur de QR code (équipe seulement) ni de la bibliothèque Supabase :
// ils sont mis en cache à leur premier usage.

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // la base de données passe toujours par le réseau
  if (url.pathname.startsWith('/e/')) return; // aperçu de partage (partage.php) : toujours le serveur, jamais mis en cache
  e.respondWith(
    fetch(e.request).then((r) => {
      // Une réponse d'erreur (403 d'un filtre réseau, 404, 5xx) n'est jamais mise en cache :
      // sinon la page de blocage remplacerait durablement un fichier de l'appli.
      if (!r.ok) return caches.match(e.request).then((c) => c || r);
      const copie = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copie));
      return r;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
