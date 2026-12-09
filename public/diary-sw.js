/* Update this version whenever an offline app asset changes. */
const cacheKey = "rajan-diary-shell-9.13";
const files = [
  "/diary.html",
  "/diary.css",
  "/diary.mjs",
  "/diary-store.mjs",
  "/diary-store-v2.mjs",
  "/diary-store-v3.mjs",
  "/diary-search.mjs",
  "/diary.webmanifest",
  "/diary-icon-192.png",
  "/diary-icon-512.png",
  "/rajan-kirana-logo.webp",
  "/mydiary-data.mjs",
  "/mydiary-offline.html",
  "/mydiary-offline.mjs",
  "/mydiary.css",
  "/mydiary.webmanifest",
];

self.addEventListener("install", (event) =>
  event.waitUntil(
    caches.open(cacheKey).then(async (cache) => {
      await cache.addAll(
        files.map(
          (url) =>
            new Request(url, {
              cache: "reload",
              credentials: "same-origin",
              redirect: "error",
            }),
        ),
      );
      await self.skipWaiting();
    }),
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
  if (
    request.mode === "navigate" &&
    (/^\/mydiary(?:\/|$)/.test(url.pathname) || url.pathname === "/diary.html")
  ) {
    const legacy =
      url.pathname === "/diary.html" &&
      url.searchParams.get("notebook") !== "1";
    // A navigation may promote an installed legacy app. Precaching uses exact static URLs.
    event.respondWith(
      (async () => {
        if (self.navigator?.onLine !== false) {
          try {
            const response = await fetch(request);
            if (response.status < 500) return response;
          } catch {
            /* The authorized offline shell can handle a transport failure. */
          }
        }
        return (
          (await caches.match(
            legacy ? "/diary.html" : "/mydiary-offline.html",
            {
              cacheName: cacheKey,
            },
          )) ?? Response.error()
        );
      })(),
    );
    return;
  }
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
