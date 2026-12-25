// Service worker: guarda o esqueleto do app para funcionar offline.
const VERSION = 'estudo-v1.1.1';
const FILES = [
  './', './index.html', './manifest.json', './css/app.css',
  './js/app.js', './js/db.js', './js/text.js', './js/chapters.js', './js/pack.js', './js/verify.js',
  './js/srs.js', './js/backup.js', './js/store.js', './js/pdf.js', './js/tts.js',
  './js/ui/common.js', './js/ui/home.js', './js/ui/book.js', './js/ui/reader.js', './js/ui/study.js',
  './js/ui/search.js', './js/ui/notes.js', './js/ui/verify.js', './js/ui/settings.js', './js/ui/icons.js',
  './fonts/Inter-Regular.woff', './fonts/Inter-SemiBold.woff', './fonts/Inter-Bold.woff',
  './vendor/pdfjs/pdf.min.mjs', './vendor/pdfjs/pdf.worker.min.mjs',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('estudo-') && k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
      return Response.error();
    }
  })());
});
