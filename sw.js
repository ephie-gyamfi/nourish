/* Keeps the app working offline. "__BUILD__" is replaced on every deploy, so phones pick up new versions. */
const V = "nourish-__BUILD__";
const FILES = ["./", "index.html", "styles.css", "foods.js", "core.js", "db.js", "app.js", "manifest.json", "vendor/zxing.min.js", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "fonts/fraunces-latin-600-normal.woff2", "fonts/fraunces-latin-500-italic.woff2", "fonts/dm-sans-latin-400-normal.woff2", "fonts/dm-sans-latin-500-normal.woff2", "fonts/dm-sans-latin-600-normal.woff2"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("nourish-") && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => { const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return; e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))); });
