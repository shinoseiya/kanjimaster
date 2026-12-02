const prefix = "story-kanji:" + self.registration.scope + ":";
const cacheName = prefix + "v11";
const url = path => new URL(path, self.registration.scope).href;
const assets = [
  "./", "./index.html", "./style.css", "./manifest.json",
  "./js/app.js", "./js/quiz.js", "./js/storage.js", "./js/statistics.js", "./js/handwriting.js", "./js/hint.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/quest-book.png", "./data/kanji-grades.json",
  ...Array.from({ length: 6 }, (_, i) => "./data/grade" + (i + 1) + ".json"),
];
const assetURLs = new Set(assets.map(url));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(path => new Request(url(path), { cache: "reload" })))));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const requestURL = new URL(event.request.url);
  requestURL.search = "";
  if (!assetURLs.has(requestURL.href)) return;

  const key = event.request.mode === "navigate" ? url("./index.html") : requestURL.href;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || fetch(event.request);
  })());
});

