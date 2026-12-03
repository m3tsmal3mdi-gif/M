/* Files are fetched past the browser's own cache, so a new build never stores an older copy of one.
   Keeps the app working with no connection: everything is cached on install and served from the cache.
   VERSION changes with every build, so a new build replaces the old cache. */
const VERSION = '__VERSION__';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './badge-96.png'/*EXTRA*/];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  const u = new URL(r.url);
  // sign-in pages (/__/auth/...) must always come from the server
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/__/')) return;
  e.respondWith(
    caches.match(r, {ignoreSearch: true}).then(hit => hit ||
      (r.mode === 'navigate' ? caches.match('./index.html') : null) ||
      fetch(r))
  );
});

// a tap on a reminder brings the app forward, or opens it
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.focus() : clients.openWindow('./');
  }));
});
