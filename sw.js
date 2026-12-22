const CACHE = "libreta-v60";
const FILES = ["./", "./index.html", "./manifest.json", "./icon.png", "./icon-192.png", "./icon-maskable.png", "./apple-touch-icon.png", "./img/lluvia.jpg", "./img/frio.jpg", "./img/calor.jpg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;   // lo externo (p. ej. el tiempo) nunca se guarda en caché
  const isPage = e.request.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("index.html");
  if (isPage) {
    // Red primero (versión más reciente); si no hay conexión, copia guardada
    e.respondWith(fetch(new Request(e.request, {cache: "no-cache"})).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => { c.put("./index.html", copy.clone()); c.put("./", copy); }); return res;
    }).catch(() => caches.match("./index.html")));
    return;
  }
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(r => r || fetch(e.request).then(res => {
    const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
  })));
});
