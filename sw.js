/**
 * PoppoPalette Service Worker
 *
 * Provides offline-first caching for all static assets using relative URLs
 * and intercepts Web Share Target POST requests via a temporary cache bucket
 * so the PWA works reliably on GitHub Pages subpaths and root deployments.
 */

const CACHE_NAME = "poppopalette-v1.7.4";
const SHARE_CACHE_NAME = "poppopalette-share-temp";
const SHARED_IMAGE_CACHE_PATH = "./__shared-image__";
const SHARE_TARGET_SUFFIX = "/share-target";
const ALLOWED_IMAGE_EXTENSION_PATTERN = /\.(png|jpe?g|webp|gif)$/i;

const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./palette-oklch.js",
  "./palette-adventure.js",
  "./palette-core.js",
  "./palette-storage.js",
  "./palette-image-extract.js",
  "./palette-card-export.js",
  "./palette-share-target.js",
  "./app-photo-ui.js",
  "./app-variant-view.js",
  "./app-detail-view.js",
  "./app-events.js",
  "./app-ui.js",
  "./manifest.json",
  "./icon.svg",
];

function resolveScopeUrl() {
  if (self.registration && typeof self.registration.scope === "string" && self.registration.scope) {
    return self.registration.scope;
  }
  return self.location.href;
}

function isValidSharedImageFile(candidate) {
  if (!candidate || typeof candidate !== "object") {
    return false;
  }
  if (typeof candidate.size !== "number" || candidate.size <= 0) {
    return false;
  }
  const hasImageMime =
    typeof candidate.type === "string" && candidate.type.toLowerCase().startsWith("image/");
  const hasImageExtension =
    typeof candidate.name === "string" && ALLOWED_IMAGE_EXTENSION_PATTERN.test(candidate.name);
  return hasImageMime || hasImageExtension;
}

function extractSharedImageFromFormData(formData) {
  if (!formData || typeof formData.get !== "function") {
    return null;
  }
  const primary = formData.get("image");
  if (isValidSharedImageFile(primary)) {
    return primary;
  }
  if (typeof formData.values === "function") {
    for (const entry of formData.values()) {
      if (isValidSharedImageFile(entry)) {
        return entry;
      }
    }
  }
  return null;
}

async function handleShareTargetPost(request) {
  const scopeUrl = resolveScopeUrl();
  const invalidRedirectUrl = new URL("./?shared=invalid", scopeUrl).href;
  const successRedirectUrl = new URL("./?shared=1", scopeUrl).href;

  try {
    const formData = await request.formData();
    const sharedFile = extractSharedImageFromFormData(formData);
    if (!sharedFile) {
      return Response.redirect(invalidRedirectUrl, 303);
    }

    const shareCache = await caches.open(SHARE_CACHE_NAME);
    const cacheKeyUrl = new URL(SHARED_IMAGE_CACHE_PATH, scopeUrl).href;
    const responseHeaders = {
      "Content-Type": sharedFile.type || "image/png",
      "X-Shared-Filename": encodeURIComponent(sharedFile.name || "shared-image.png"),
    };
    await shareCache.put(cacheKeyUrl, new Response(sharedFile, { headers: responseHeaders }));
    return Response.redirect(successRedirectUrl, 303);
  } catch (_shareError) {
    return Response.redirect(invalidRedirectUrl, 303);
  }
}

function matchIndexFallback() {
  const scopeUrl = resolveScopeUrl();
  const scopedIndexUrl = new URL("./index.html", scopeUrl).href;
  return caches.match("./index.html").then((hit) => hit || caches.match(scopedIndexUrl));
}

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
            .filter((cacheName) => cacheName !== CACHE_NAME && cacheName !== SHARE_CACHE_NAME)
            .map((staleCacheName) => caches.delete(staleCacheName))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (fetchEvent) => {
  const { request } = fetchEvent;
  const requestUrl = new URL(request.url);

  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  if (request.method === "POST" && requestUrl.pathname.endsWith(SHARE_TARGET_SUFFIX)) {
    fetchEvent.respondWith(handleShareTargetPost(request));
    return;
  }

  if (request.method !== "GET") {
    return;
  }

  const isShareQueryNavigation =
    request.mode === "navigate" && requestUrl.searchParams.has("shared");

  fetchEvent.respondWith(
    (isShareQueryNavigation ? Promise.resolve(null) : caches.match(request)).then(
      (cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.ok && networkResponse.type === "basic") {
              if (!isShareQueryNavigation) {
                const responseClone = networkResponse.clone();
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(request, responseClone);
                });
              }
              return networkResponse;
            }
            if (request.mode === "navigate") {
              return matchIndexFallback().then((fallback) => fallback || networkResponse);
            }
            return networkResponse;
          })
          .catch(() => {
            if (request.mode === "navigate") {
              return matchIndexFallback();
            }
            return new Response("Offline", {
              status: 503,
              statusText: "Service Unavailable",
            });
          });
      }
    )
  );
});
