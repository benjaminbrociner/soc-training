/* Offline support. Bump VERSION whenever you change index.html or app.js so installed copies pick up the update.
   Bump IMG_VERSION whenever you replace a picture in img/: pictures are cached on first view and served from
   that cache, so a changed picture only reaches installed copies under a new image-cache name. */
const PREFIX = "soc-training-";
const VERSION = PREFIX + "v3";
const IMG_VERSION = 2;
const IMG_CACHE = PREFIX + "img-v" + IMG_VERSION;   /* kept across app versions, so offline pictures survive updates */
const SHELL = [
  "./", "index.html", "app.js", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "fonts/ibm-plex-sans-latin-400-normal.woff2", "fonts/ibm-plex-sans-latin-500-normal.woff2", "fonts/ibm-plex-sans-latin-600-normal.woff2",
  "fonts/ibm-plex-mono-latin-400-normal.woff2", "fonts/ibm-plex-mono-latin-500-normal.woff2", "fonts/ibm-plex-mono-latin-600-normal.woff2"
];

self.addEventListener("install", e => {
  /* cache:"reload" skips the browser's HTTP cache, so a new version never precaches the old files */
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(SHELL.map(u => new Request(u, {cache: "reload"}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    /* Only touch this app's caches: other GitHub Pages projects share the same origin. This also removes
       older image caches, including the unversioned "soc-training-img". */
    .then(keys => Promise.all(keys
      .filter(k => k.startsWith(PREFIX) && k !== VERSION && k !== IMG_CACHE)
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if(req.method !== "GET" || url.origin !== self.location.origin) return;   /* only ever touch our own files */

  /* pictures, fonts and icons: cache first, looked up only in the cache this version owns */
  if(/\/(img|fonts|icons)\//.test(url.pathname)){
    const name = url.pathname.includes("/img/") ? IMG_CACHE : VERSION;
    e.respondWith(caches.open(name).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if(res.ok) c.put(req, res.clone());
      return res;
    }))));
    return;
  }

  /* page, script, manifest: network first so content fixes arrive right away, cache when offline */
  e.respondWith(fetch(req).then(res => {
    if(res.ok){ const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.open(VERSION).then(c => c.match(req, {ignoreSearch:true})
    .then(hit => hit || (req.mode === "navigate" ? c.match("index.html") : Response.error())))));
});
