// BorrowIt service worker: app shell works offline, photos and libraries are cached.
const VERSION = 'borrowit-v2';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  "./assets/icon-180.png",
  "./assets/icon-192.png",
  "./assets/icon-32.png",
  "./assets/icon-512.png",
  "./assets/icon-64.png",
  "./assets/icon-maskable-512.png",
  "./assets/logo-full.png",
  "./assets/logo-mark.png",
  "./css/app.css",
  "./js/actions.js",
  "./js/app.js",
  "./js/backend-local.js",
  "./js/backend-supabase.js",
  "./js/calendar.js",
  "./js/config.js",
  "./js/icons.js",
  "./js/idb.js",
  "./js/install.js",
  "./js/logic.js",
  "./js/nav.js",
  "./js/screens/auth.js",
  "./js/screens/booking.js",
  "./js/screens/bookings.js",
  "./js/screens/handover.js",
  "./js/screens/home.js",
  "./js/screens/item.js",
  "./js/screens/lend.js",
  "./js/screens/listing-form.js",
  "./js/screens/messages.js",
  "./js/screens/misc.js",
  "./js/screens/profile.js",
  "./js/screens/request.js",
  "./js/screens/support.js",
  "./js/screens/verify.js",
  "./js/seed.js",
  "./js/store.js",
  "./js/ui.js",
  "./js/util.js",
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Supabase API and realtime: always live, never cached
  if (url.hostname.endsWith('supabase.co') && !url.pathname.startsWith('/storage/v1/object/public/')) return;

  // Photos, fonts and the Supabase library: cache first
  if (url.pathname.startsWith('/storage/v1/object/public/') || url.hostname.includes('fonts.g') || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; } catch (err) { return hit || Response.error(); }
    }));
    return;
  }

  // App files: network first so updates show up, cache when offline
  if (url.origin === self.location.origin) {
    const fromCache = () => caches.match(req).then((hit) => hit || caches.match('./index.html'));
    const net = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    });
    // weak signal: fall back to the cached copy after 4 seconds
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 4000));
    e.respondWith(Promise.race([net, timeout]).then((res) => res || caches.match(req).then((hit) => hit || net)).catch(fromCache));
  }
});
