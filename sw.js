// Réseau d'abord (toujours la dernière version), copie locale si hors ligne.
const CACHE = 'imposteur';
const FICHIERS = ['./', 'index.html', 'style.css', 'graphe.js', 'moteur.js', 'jeu.js', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(e.request);
      if (r.ok) e.waitUntil(c.put(e.request, r.clone()));
      return r;
    } catch (err) {
      const r = await c.match(e.request);
      if (r) return r;
      throw err;
    }
  })());
});
