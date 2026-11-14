/* Offline support. Bump VERSION whenever you change index.html or app.js so phones pick up the update. */
const VERSION = "soc-training-v2";
const IMG_CACHE = "soc-training-img";        /* pictures are cached as students view them, kept across versions */
const SHELL = [
  "./", "index.html", "app.js", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "fonts/ibm-plex-sans-latin-400-normal.woff2", "fonts/ibm-plex-sans-latin-500-normal.woff2", "fonts/ibm-plex-sans-latin-600-normal.woff2",
  "fonts/ibm-plex-mono-latin-400-normal.woff2", "fonts/ibm-plex-mono-latin-500-normal.woff2", "fonts/ibm-plex-mono-latin-600-normal.woff2"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== IMG_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if(req.method !== "GET" || url.origin !== self.location.origin) return;   /* only ever touch our own files */

  /* pictures and fonts never change: cache first */
  if(/\/(img|fonts|icons)\//.test(url.pathname)){
    const name = url.pathname.includes("/img/") ? IMG_CACHE : VERSION;
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if(res.ok){ const copy = res.clone(); caches.open(name).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  /* page, script, manifest: network first so content fixes reach students, cache when offline */
  e.respondWith(fetch(req).then(res => {
    if(res.ok){ const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, {ignoreSearch:true})
    .then(hit => hit || (req.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
