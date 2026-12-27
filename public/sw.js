// Offline copy of the app. The build (vite.config.js) fills in these three lines.
const VERSION = "dev";
const FILES = [];
const ENTRY = [];

const CACHE = "overload-" + VERSION;

// Download the whole new version before using any of it. If a file is missing, or the page doesn't match
// the scripts (a half-finished deploy), this fails, the current version stays, and it is retried later.
self.addEventListener("install", (event) => event.waitUntil((async () => {
  if (!FILES.length) return;
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })));
  const html = await (await cache.match("./")).text();
  if (!ENTRY.every((f) => html.includes(f))) { await caches.delete(CACHE); throw new Error("page and scripts don't match"); }
})()));

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith("overload-") && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener("message", (event) => { if (event.data === "activate") self.skipWaiting(); });

// Only the app's own files come from the offline copy. Anything else (e.g. the sync API) is never cached.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!FILES.length || req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(req.mode === "navigate" ? "./" : req, { ignoreVary: true })) || fetch(req);
  })());
});
