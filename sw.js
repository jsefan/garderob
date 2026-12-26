// Работа без интернета. Страница: сначала сеть (обновления видны при следующем открытии), через 3 с или
// без связи — сохранённая копия. Файлы с ?v= и шрифты: сначала копия. Модуль вырезания (~20 МБ) лежит
// в отдельном кэше и не перекачивается при каждом обновлении.
// Перед выкладкой: node tools/release.js — поднимает версию здесь и в index.html.
const V = 1;
const SHELL = "garderob-v" + V;
const HEAVY = "garderob-vendor-1"; // менять, только если обновились файлы в vendor/
const FILES = [
  "./", "style.css?v=" + V, "app.js?v=" + V, "cut-worker.js?v=" + V, "manifest.webmanifest",
  "fonts/golos-cyr.woff2", "fonts/golos-lat.woff2", "fonts/tenor-cyr.woff2", "fonts/tenor-lat.woff2",
  "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("garderob-") && k !== SHELL && k !== HEAVY).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      try {
        const res = await Promise.race([
          fetch(req, { cache: "no-store" }),
          new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 3000)),
        ]);
        if (res.ok) { cache.put("./", res.clone()); return res; }
      } catch (err) { /* нет связи или медленно */ }
      return (await cache.match("./")) || fetch(req);
    })());
    return;
  }

  const heavy = url.pathname.includes("/vendor/");
  e.respondWith((async () => {
    const cache = await caches.open(heavy ? HEAVY : SHELL);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  })());
});
