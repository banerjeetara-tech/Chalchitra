// Offline cache. Network first, so a new version shows up on the next visit; the cache answers when offline.
// The RAW decoder (lib/flashraw, about 8 MB) is cached the first time a RAW file is opened, not up front.
const C = 'chalchitra-v35';
const FILES = ['./', 'index.html', 'video.js', 'music.js', 'studio.html', 'quick.html', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'samples/portrait.jpg', 'samples/skyline.jpg', 'samples/waterfall.jpg', 'samples/beach.jpg', 'samples/camera.jpg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  // pages and scripts always ask the server whether there is a newer copy (the phone's own cache could keep an old one for 10 minutes)
  const u = new URL(e.request.url), fresh = /(\/|\.html|\.js|\.json)$/.test(u.pathname);
  e.respondWith((fresh ? fetch(e.request, { cache: 'no-cache' }).catch(() => fetch(e.request)) : fetch(e.request)).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
