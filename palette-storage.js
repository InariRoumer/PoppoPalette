/**
 * @file palette-storage.js
 * @layer LAYER 3: FORMATTERS & STORAGE
 * @responsibility Pure CSS/AI-prompt/JSON serialization and localStorage history persistence (with 4-tuple deduplication and legacy v1.0 record fallback).
 * @inputs PaletteRecord objects, optional overrides/storage implementations, and Layer 1/2 exports from palette-core.js.
 * @outputs Formatted CSS/AI/JSON strings, validated/normalized PaletteRecord arrays, and HistorySaveResult objects via globalThis.PoppoPaletteStorage and CommonJS module.exports.
 * @dependencies ./palette-core.js (Layer 1 & Layer 2). Zero DOM references.
 */

// === [LAYER 3: FORMATTERS & STORAGE] ===

(function initializePoppoPaletteStorage(globalScope) {
  const core =
    typeof require === "function" && typeof module !== "undefined" && module.exports
      ? require("./palette-core.js")
      : {
          PALETTE_CONFIG,
          isValidHexColor,
          normalizeHexColor,
          normalizePaletteMode,
          normalizePaletteVariant,
          sanitizeTokenOverrides,
          hasTokenOverrides,
          applyCustomNameSuffix,
          isSamePaletteKey,
        };

  /**
   * @typedef {Object} HistorySaveResult
   * @property {boolean} saved - Whether a new record was persisted.
   * @property {"saved" | "duplicate" | "storage_error"} reason - Outcome code.
   * @property {PaletteRecord[]} history - Resulting history array (newest first).
   */

  /**
   * Formats a PaletteRecord into a copy-ready CSS custom properties block.
   * @param {PaletteRecord} paletteRecord - Generated palette record.
   * @returns {string} CSS :root custom properties string.
   */
  function formatCssVariables(paletteRecord) {
    const normalizedVariant = core.normalizePaletteVariant(paletteRecord.variant);
    const headerComment = `  /* ${core.PALETTE_CONFIG.appName} v${paletteRecord.version} | ${paletteRecord.mode} | ${normalizedVariant} | seed: ${paletteRecord.seedHex} */`;
    const variableLines = core.PALETTE_CONFIG.tokenDefinitions.map(
      (definition) => `  ${definition.cssVariable}: ${paletteRecord.tokens[definition.key]};`
    );
    return [":root {", headerComment, ...variableLines, "}"].join("\n");
  }

  /**
   * Formats a PaletteRecord into the structured AI prompt text format.
   * Adds `customized="true"` only when at least one manual token override exists.
   * @param {PaletteRecord} paletteRecord - Generated or customized palette record.
   * @returns {string} Structured XML-like AI instruction text.
   */
  function formatAiPrompt(paletteRecord) {
    const normalizedVariant = core.normalizePaletteVariant(paletteRecord.variant);
    const customizedAttribute = core.hasTokenOverrides(paletteRecord.overrides)
      ? ' customized="true"'
      : "";
    const openingTag = `<ui_color_palette app="${core.PALETTE_CONFIG.appName}" schema="${paletteRecord.version}" mode="${paletteRecord.mode}" variant="${normalizedVariant}" seed="${paletteRecord.seedHex}"${customizedAttribute}>`;
    const tokenLines = core.PALETTE_CONFIG.tokenDefinitions.map((definition) => {
      const tokenHex = paletteRecord.tokens[definition.key];
      const keyAndHex = `${definition.key}: ${tokenHex}`.padEnd(
        core.PALETTE_CONFIG.aiPromptAlignmentWidth,
        " "
      );
      return `  ${keyAndHex} # ${definition.description}`;
    });
    return [openingTag, ...tokenLines, "</ui_color_palette>"].join("\n");
  }

  /**
   * Serializes a PaletteRecord into formatted JSON conforming to schema v1.0,
   * including normalized manual token `overrides` (empty object when unedited).
   * @param {PaletteRecord} paletteRecord - Generated or customized palette record.
   * @returns {string} Indented JSON string.
   */
  function formatPaletteJson(paletteRecord) {
    const normalizedOverrides = core.sanitizeTokenOverrides(paletteRecord.overrides);
    const schemaOrderedRecord = {
      version: paletteRecord.version,
      id: paletteRecord.id,
      name: paletteRecord.name,
      seedHex: paletteRecord.seedHex,
      mode: paletteRecord.mode,
      variant: core.normalizePaletteVariant(paletteRecord.variant),
      overrides: normalizedOverrides,
      tokens: {
        bg: paletteRecord.tokens.bg,
        surface: paletteRecord.tokens.surface,
        surfaceHover: paletteRecord.tokens.surfaceHover,
        border: paletteRecord.tokens.border,
        text: paletteRecord.tokens.text,
        textMuted: paletteRecord.tokens.textMuted,
        accent: paletteRecord.tokens.accent,
        accentText: paletteRecord.tokens.accentText,
      },
      createdAt: paletteRecord.createdAt,
    };
    return JSON.stringify(schemaOrderedRecord, null, 2);
  }

  /**
   * Validates that a deserialized object conforms to the PaletteRecord schema.
   * Accepts legacy records that omit `variant` or `overrides`.
   * @param {unknown} candidate - Parsed JSON entry to validate.
   * @returns {boolean} True when candidate is a valid PaletteRecord.
   */
  function isValidPaletteRecord(candidate) {
    if (!candidate || typeof candidate !== "object") {
      return false;
    }
    const record = /** @type {Record<string, unknown>} */ (candidate);
    if (
      typeof record.id !== "string" ||
      typeof record.name !== "string" ||
      typeof record.seedHex !== "string" ||
      !core.isValidHexColor(record.seedHex) ||
      (record.mode !== "dark" && record.mode !== "light") ||
      !record.tokens ||
      typeof record.tokens !== "object"
    ) {
      return false;
    }
    const tokensObject = /** @type {Record<string, unknown>} */ (record.tokens);
    return core.PALETTE_CONFIG.tokenDefinitions.every(
      (definition) =>
        typeof tokensObject[definition.key] === "string" &&
        core.isValidHexColor(/** @type {string} */ (tokensObject[definition.key]))
    );
  }

  /**
   * Normalizes a validated stored record, filling in `variant: "standard"` and
   * `overrides: {}` for legacy v1.0 history entries, and syncing " (Custom)".
   * @param {PaletteRecord} record - Validated record from storage.
   * @returns {PaletteRecord} Normalized palette record with explicit variant and overrides.
   */
  function normalizeStoredPaletteRecord(record) {
    const normalizedOverrides = core.sanitizeTokenOverrides(record.overrides);
    const isCustomized = Object.keys(normalizedOverrides).length > 0;
    return {
      version: typeof record.version === "string" ? record.version : core.PALETTE_CONFIG.schemaVersion,
      id: record.id,
      name: core.applyCustomNameSuffix(record.name, isCustomized),
      seedHex: core.normalizeHexColor(record.seedHex) || core.PALETTE_CONFIG.defaultSeedHex,
      mode: core.normalizePaletteMode(record.mode),
      variant: core.normalizePaletteVariant(record.variant),
      overrides: normalizedOverrides,
      tokens: {
        bg: core.normalizeHexColor(record.tokens.bg) || record.tokens.bg,
        surface: core.normalizeHexColor(record.tokens.surface) || record.tokens.surface,
        surfaceHover: core.normalizeHexColor(record.tokens.surfaceHover) || record.tokens.surfaceHover,
        border: core.normalizeHexColor(record.tokens.border) || record.tokens.border,
        text: core.normalizeHexColor(record.tokens.text) || record.tokens.text,
        textMuted: core.normalizeHexColor(record.tokens.textMuted) || record.tokens.textMuted,
        accent: core.normalizeHexColor(record.tokens.accent) || record.tokens.accent,
        accentText: core.normalizeHexColor(record.tokens.accentText) || record.tokens.accentText,
      },
      createdAt: typeof record.createdAt === "string" ? record.createdAt : "",
    };
  }

  /**
   * Resolves a usable Storage instance (defaults to browser localStorage).
   * @param {Storage} [storageOverride] - Optional Storage implementation for testing.
   * @returns {Storage | null} Storage instance or null if unavailable.
   */
  function resolveStorage(storageOverride) {
    if (storageOverride) {
      return storageOverride;
    }
    try {
      return typeof window !== "undefined" ? window.localStorage : null;
    } catch (_storageAccessError) {
      return null;
    }
  }

  /**
   * Loads saved palette records from persistent localStorage.
   * Legacy records missing `variant` or `overrides` fall back to `"standard"` and `{}`.
   * @param {Storage} [storageOverride] - Optional Storage implementation.
   * @returns {PaletteRecord[]} Validated palette records ordered newest first.
   */
  function loadPaletteHistory(storageOverride) {
    const storage = resolveStorage(storageOverride);
    if (!storage) {
      return [];
    }
    try {
      const rawJson = storage.getItem(core.PALETTE_CONFIG.storageKey);
      if (!rawJson) {
        return [];
      }
      const parsedValue = JSON.parse(rawJson);
      if (!Array.isArray(parsedValue)) {
        return [];
      }
      return parsedValue
        .filter((entry) => isValidPaletteRecord(entry))
        .map((entry) => normalizeStoredPaletteRecord(entry));
    } catch (_parseError) {
      return [];
    }
  }

  /**
   * Persists a palette history array to localStorage.
   * @param {PaletteRecord[]} historyRecords - Records to store.
   * @param {Storage} [storageOverride] - Optional Storage implementation.
   * @returns {boolean} True when persistence succeeded.
   */
  function savePaletteHistory(historyRecords, storageOverride) {
    const storage = resolveStorage(storageOverride);
    if (!storage) {
      return false;
    }
    try {
      storage.setItem(core.PALETTE_CONFIG.storageKey, JSON.stringify(historyRecords));
      return true;
    } catch (_writeError) {
      return false;
    }
  }

  /**
   * Prepends a PaletteRecord to history unless the latest stored entry already
   * has the identical (seedHex, mode, variant, canonical overrides) 4-tuple.
   * @param {PaletteRecord} paletteRecord - Palette record to append.
   * @param {Storage} [storageOverride] - Optional Storage implementation.
   * @returns {HistorySaveResult} Result indicating saved, duplicate, or error.
   */
  function appendPaletteToHistory(paletteRecord, storageOverride) {
    const existingHistory = loadPaletteHistory(storageOverride);
    const latestRecord = existingHistory[0];

    if (core.isSamePaletteKey(latestRecord, paletteRecord)) {
      return { saved: false, reason: "duplicate", history: existingHistory };
    }

    const normalizedRecord = normalizeStoredPaletteRecord(paletteRecord);
    const updatedHistory = [normalizedRecord, ...existingHistory].slice(
      0,
      core.PALETTE_CONFIG.maxHistoryItems
    );
    const writeSucceeded = savePaletteHistory(updatedHistory, storageOverride);

    if (!writeSucceeded) {
      return { saved: false, reason: "storage_error", history: existingHistory };
    }

    return { saved: true, reason: "saved", history: updatedHistory };
  }

  /**
   * Removes a palette record from history by its ID and persists the change.
   * @param {string} targetPaletteId - ID of the palette record to remove.
   * @param {Storage} [storageOverride] - Optional Storage implementation.
   * @returns {PaletteRecord[]} Updated history array.
   */
  function deletePaletteFromHistory(targetPaletteId, storageOverride) {
    const existingHistory = loadPaletteHistory(storageOverride);
    const filteredHistory = existingHistory.filter((record) => record.id !== targetPaletteId);
    savePaletteHistory(filteredHistory, storageOverride);
    return filteredHistory;
  }

  const storageApi = Object.freeze({
    formatCssVariables,
    formatAiPrompt,
    formatPaletteJson,
    isValidPaletteRecord,
    normalizeStoredPaletteRecord,
    resolveStorage,
    loadPaletteHistory,
    savePaletteHistory,
    appendPaletteToHistory,
    deletePaletteFromHistory,
  });

  if (globalScope) {
    globalScope.PoppoPaletteStorage = storageApi;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = storageApi;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
