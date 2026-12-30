/**
 * PoppoPalette Service Worker
 *
 * Provides offline-first caching for all static assets using relative URLs
 * so the PWA works reliably on GitHub Pages subpaths and root deployments.
 */

const CACHE_NAME = "poppopalette-v1.5.1";

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./palette-oklch.js",
  "./palette-adventure.js",
  "./palette-core.js",
  "./palette-storage.js",
  "./palette-image-extract.js",
  "./app-ui.js",
  "./manifest.json",
  "./icon.svg",
];

self.addEventListener("install", (installEvent) => {
  installEvent.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (activateEvent) => {
  activateEvent.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => cacheName !== CACHE_NAME)
            .map((staleCacheName) => caches.delete(staleCacheName))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (fetchEvent) => {
  const { request } = fetchEvent;

  if (request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  fetchEvent.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok && networkResponse.type === "basic") {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          if (request.mode === "navigate") {
            return caches.match("./index.html");
          }
          return new Response("Offline", {
            status: 503,
            statusText: "Service Unavailable",
          });
        });
    })
  );
});
