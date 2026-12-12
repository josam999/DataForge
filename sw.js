/* DataForge service worker.
   Shell files are precached so the app opens with no network. Pages and scripts
   (page, .js and .css) are fetched network-first, so a returning visitor always gets the
   newest build; the cache is only the fallback when the network fails. Icons and other
   static files are cache first. */
const CACHE = 'dataforge-v10';
const SHELL = [
  "./",
  "./index.html",
  "./about.html",
  "./app.css",
  "./db.js",
  "./engine.js",
  "./glossary.js",
  "./placement.js",
  "./content1.js",
  "./content2.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // the mail/resolver APIs go straight to the network

  // Pages, scripts and styles: network first, so a returning visitor gets the newest build.
  // The cache is only the fallback when the network fails.
  if (req.mode === 'navigate' || /\.(?:js|css)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
    );
    return;
  }

  // Everything else (icons, images, fonts): cache first.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
