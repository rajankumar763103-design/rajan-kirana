/* Update this version whenever an offline app asset changes. */
const cacheKey = "rajan-diary-shell-8.4";
const files = [
  "/diary.html",
  "/diary.css",
  "/diary.mjs",
  "/diary-store.mjs",
  "/diary-search.mjs",
  "/diary.webmanifest",
  "/diary-icon-192.png",
  "/diary-icon-512.png",
  "/rajan-kirana-logo.webp",
];

self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheKey)
      .then((cache) =>
        cache.addAll(files.map((url) => new Request(url, { cache: "reload" }))),
      ),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("rajan-diary-shell-") && name !== cacheKey)
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  ),
);

self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (files.includes(url.pathname)) {
    event.respondWith(
      caches
        .open(cacheKey)
        .then(
          async (cache) => (await cache.match(url.pathname)) ?? fetch(request),
        ),
    );
    return;
  }
  // Only top-level app navigation gets the public shell on transport failure.
  // Auth, data requests, RSC payloads and mutations always use the network.
  if (
    request.mode === "navigate" &&
    /^\/(?:$|(?:product|catalogue|products|search|edit|prices|staff|sign-in|manage)(?:\/|$))/.test(
      url.pathname,
    )
  ) {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match("/diary.html", { cacheName: cacheKey })) ??
          Response.error(),
      ),
    );
  }
});
