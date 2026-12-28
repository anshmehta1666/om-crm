// Om Agarbatti CRM service worker.
// It only keeps the APP FILES (screens, scripts, icons) so the app opens quickly.
// It NEVER stores shop data: Supabase requests (other website) are not touched at all,
// and nothing here can bring back deleted products.
const CACHE = 'om-crm-v5'; // change this number to force every device to drop its old copy
const APP_FILES = [
  './',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

// Delete every older cache (including ones made by earlier versions of the app) and take over at once.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Only this app's own files. Everything else (Supabase data + login) goes straight to the internet.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Always ask the server first. For the page itself, skip the browser's HTTP cache too
  // (GitHub Pages lets browsers keep pages for 10 minutes), so a new version shows up immediately.
  const fresh = req.mode === 'navigate' ? new Request(req, { cache: 'no-store' }) : req;
  event.respondWith(
    fetch(fresh)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      // offline: show the saved app shell (it will say it cannot reach the database; it holds no shop data)
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./') : undefined)))
  );
});
