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

// Closed-app reminders: the relay sends an empty push at each reminder's time; the text to show
// is read from the database the page filled (it never leaves the device).
const idb = (store, fn) => new Promise((ok, no) => {
  const q = indexedDB.open('masaa-push', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('items', {keyPath: 'tag'}); q.result.createObjectStore('shown', {keyPath: 'tag'}); };
  q.onerror = () => no(q.error);
  q.onsuccess = () => { const d = q.result, t = d.transaction(store, 'readwrite'), r = fn(t.objectStore(store)); t.oncomplete = () => { d.close(); ok(r && r.result); }; t.onerror = () => no(t.error); };
});
self.addEventListener('push', e => e.waitUntil((async () => {
  // an open, visible page announces its own reminders (with the voice)
  const wins = await clients.matchAll({type: 'window', includeUncontrolled: true});
  if (wins.some(w => w.visibilityState === 'visible')) return;
  const now = Date.now();
  const [items, shown] = await Promise.all([idb('items', s => s.getAll()), idb('shown', s => s.getAll())]);
  const seen = new Set((shown || []).map(x => x.tag));
  const due = (items || []).filter(i => i.at <= now + 9e4 && i.at > now - 30 * 6e4 && !seen.has(i.tag)).sort((a, b) => a.at - b.at);
  if (!due.length) {
    // the browser requires every push to show something; show it and take it back at once
    await self.registration.showNotification('مسعى', {tag: 'idle', silent: true, icon: 'icon-192.png', badge: 'badge-96.png'});
    (await self.registration.getNotifications({tag: 'idle'})).forEach(n => n.close());
    return;
  }
  await idb('shown', s => { due.forEach(i => s.put({tag: i.tag, t: now})); });
  await Promise.all(due.map(i => self.registration.showNotification(i.title, {body: i.body, tag: i.tag, lang: 'ar', dir: 'rtl', icon: 'icon-192.png', badge: 'badge-96.png'})));
})()));
