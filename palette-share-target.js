/**
 * @file palette-share-target.js
 * @layer LAYER 4 (Web Share Target Receiver)
 * @responsibility Parses Web Share Target query parameters, retrieves a shared image once from the temporary Cache Storage bucket, deletes it immediately to guarantee non-persistence, and cleans the URL query string.
 * @inputs Window location/history, Cache Storage API, File/Blob constructors (or injectable env object for CLI testing).
 * @outputs Query state strings, cleaned URLs, and one-shot shared File/Blob results via globalThis.PoppoPaletteShareTarget and CommonJS module.exports.
 * @dependencies None (uses browser URL / History / Cache Storage / File APIs only; shares contract constants with ./sw.js).
 */

// === [LAYER 4: WEB SHARE TARGET RECEIVER] ===

(function initializePoppoPaletteShareTarget(globalScope) {
  /** Shared contract constants matching sw.js for temporary non-persistent image handoff. */
  const SHARE_TARGET_CONFIG = Object.freeze({
    /** Dedicated temporary cache bucket preserved by sw.js activate and cleared on read. */
    shareCacheName: "poppopalette-share-temp",
    /** Relative synthetic cache entry path resolved against scope/location for GitHub Pages subpaths. */
    sharedImageCachePath: "./__shared-image__",
    /** Query flag appended by sw.js 303 redirect (?shared=1 or ?shared=invalid). */
    shareQueryParam: "shared",
    /** Fallback filename and MIME type when shared response headers omit metadata. */
    defaultFilename: "shared-image.png",
    defaultMimeType: "image/png",
  });

  const SHARE_CACHE_NAME = SHARE_TARGET_CONFIG.shareCacheName;
  const SHARED_IMAGE_CACHE_PATH = SHARE_TARGET_CONFIG.sharedImageCachePath;
  const SHARE_QUERY_PARAM = SHARE_TARGET_CONFIG.shareQueryParam;

  /**
   * @typedef {"received"|"invalid"|"none"} ShareQueryState
   * @typedef {{
   *   status: "received"|"invalid"|"none"|"empty"|"unsupported"|"error",
   *   file: File|Blob|null,
   *   filename?: string
   * }} ConsumeSharedImageResult
   */

  /**
   * Parses a URL search string and classifies the Web Share Target handoff state.
   *
   * @param {string} search
   * @returns {ShareQueryState}
   */
  function parseShareQuery(search) {
    if (typeof search !== "string" || search.length === 0) {
      return "none";
    }
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    const flag = params.get(SHARE_QUERY_PARAM);
    if (flag === "1") return "received";
    if (flag === "invalid") return "invalid";
    return "none";
  }

  /**
   * Returns a URL string with only the `shared` query parameter removed while
   * preserving all other query parameters and hash fragments.
   *
   * @param {string} href
   * @returns {string}
   */
  function buildCleanUrlWithoutShareParam(href) {
    if (typeof href !== "string") return "";
    try {
      const parsed = new URL(href);
      parsed.searchParams.delete(SHARE_QUERY_PARAM);
      return parsed.toString();
    } catch (_invalidUrlError) {
      return href;
    }
  }

  function decodeSafeFilename(rawHeader) {
    if (typeof rawHeader !== "string" || rawHeader.trim().length === 0) {
      return SHARE_TARGET_CONFIG.defaultFilename;
    }
    try {
      const decoded = decodeURIComponent(rawHeader.trim());
      return decoded.length > 0 ? decoded : SHARE_TARGET_CONFIG.defaultFilename;
    } catch (_decodeError) {
      return SHARE_TARGET_CONFIG.defaultFilename;
    }
  }

  function cleanShareUrl(loc, hist) {
    if (!loc || typeof loc.href !== "string" || !hist || typeof hist.replaceState !== "function") {
      return;
    }
    try {
      const cleanedUrl = buildCleanUrlWithoutShareParam(loc.href);
      if (cleanedUrl && cleanedUrl !== loc.href) {
        hist.replaceState(hist.state || null, "", cleanedUrl);
      }
    } catch (_historyError) {
      // Ignore history API restrictions in opaque origins.
    }
  }

  /**
   * Consumes a pending shared image from temporary Cache Storage when the URL
   * carries `?shared=1`, immediately deletes the cached entry, and strips the
   * `shared` query parameter via history.replaceState to prevent re-triggering on reload.
   *
   * @param {Object} [env]
   * @returns {Promise<ConsumeSharedImageResult>}
   */
  async function consumeSharedImage(env) {
    const loc =
      env && "location" in env
        ? env.location
        : typeof window !== "undefined" && window.location
          ? window.location
          : null;
    const hist =
      env && "history" in env
        ? env.history
        : typeof window !== "undefined" && window.history
          ? window.history
          : null;
    const cacheStorage =
      env && "caches" in env
        ? env.caches
        : typeof globalThis !== "undefined" && globalThis.caches
          ? globalThis.caches
          : null;
    const FileCtor =
      env && "File" in env
        ? env.File
        : typeof globalThis !== "undefined" && typeof globalThis.File === "function"
          ? globalThis.File
          : null;

    const queryState = parseShareQuery(loc && typeof loc.search === "string" ? loc.search : "");
    if (queryState === "none") {
      return { status: "none", file: null };
    }
    if (queryState === "invalid") {
      cleanShareUrl(loc, hist);
      return { status: "invalid", file: null };
    }

    try {
      if (!cacheStorage || typeof cacheStorage.open !== "function") {
        return { status: "unsupported", file: null };
      }

      const shareCache = await cacheStorage.open(SHARE_CACHE_NAME);
      let resolvedKey = SHARED_IMAGE_CACHE_PATH;
      if (loc && typeof loc.href === "string") {
        try {
          resolvedKey = new URL(SHARED_IMAGE_CACHE_PATH, loc.href).href;
        } catch (_urlError) {
          resolvedKey = SHARED_IMAGE_CACHE_PATH;
        }
      }

      let matchedKey = resolvedKey;
      let matchedResponse = await shareCache.match(resolvedKey);
      if (!matchedResponse && resolvedKey !== SHARED_IMAGE_CACHE_PATH) {
        matchedKey = SHARED_IMAGE_CACHE_PATH;
        matchedResponse = await shareCache.match(SHARED_IMAGE_CACHE_PATH);
      }

      if (matchedResponse) {
        try {
          await shareCache.delete(matchedKey);
        } catch (_deleteError) {
          // Best-effort cleanup of matched temporary cache key.
        }
      }

      if (!matchedResponse) {
        return { status: "empty", file: null };
      }

      const blob = await matchedResponse.blob();
      if (!blob || typeof blob.size !== "number" || blob.size <= 0) {
        return { status: "empty", file: null };
      }

      const headerGetter =
        matchedResponse.headers && typeof matchedResponse.headers.get === "function"
          ? matchedResponse.headers
          : null;
      const filename = decodeSafeFilename(headerGetter ? headerGetter.get("X-Shared-Filename") : "");
      const mimeType =
        (typeof blob.type === "string" && blob.type) ||
        (headerGetter && headerGetter.get("Content-Type")) ||
        SHARE_TARGET_CONFIG.defaultMimeType;
      const file =
        typeof FileCtor === "function" ? new FileCtor([blob], filename, { type: mimeType }) : blob;

      return { status: "received", file, filename };
    } catch (_consumeError) {
      return { status: "error", file: null };
    } finally {
      cleanShareUrl(loc, hist);
    }
  }

  const shareTargetApi = Object.freeze({
    SHARE_TARGET_CONFIG,
    SHARE_CACHE_NAME,
    SHARED_IMAGE_CACHE_PATH,
    SHARE_QUERY_PARAM,
    parseShareQuery,
    buildCleanUrlWithoutShareParam,
    consumeSharedImage,
  });

  if (typeof module !== "undefined" && module.exports) module.exports = shareTargetApi;
  if (globalScope && typeof globalScope === "object") globalScope.PoppoPaletteShareTarget = shareTargetApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
