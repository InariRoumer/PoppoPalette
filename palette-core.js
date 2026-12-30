/**
 * @file palette-core.js
 * @layer LAYER 1: CONFIG & CONSTANTS, LAYER 2: PURE LOGIC
 * @responsibility Single-seed color conversion, 6 classic + 4 adventure UI palette generation (delegating "paper" to palette-oklch.js and "adv_*" to palette-adventure.js), immutable per-token override application, WCAG 2.1 contrast verification, and schema v1.0 record construction.
 * @inputs seedHex (#RRGGBB string), mode ("dark" | "light"), variant (classic 6 or adventure adv_*), optional overrides map, optional deterministic timestamp/randomSuffix.
 * @outputs PaletteTokens, PaletteRecord (with normalized overrides), ordered 6-item classic / 4-item adventure PaletteRecord[], and WCAG contrast metrics.
 * @dependencies ./palette-oklch.js (Layer 2 OKLCH), ./palette-adventure.js (Layer 2 Adventure; zero browser, DOM, or storage dependencies).
 */

// === [LAYER 1: CONFIG & CONSTANTS] ===

/**
 * Fixed-order definitions for the 5 palette taste variants.
 * Each variant tunes neutral surface tinting, background lightness offset, and
 * accent saturation/lightness envelopes while preserving WCAG readability.
 */
const PALETTE_VARIANTS = Object.freeze([
  Object.freeze({
    /** Standard baseline matching PoppoPalette v1.0 balance. */
    key: "standard",
    label: "標準",
    title: "Standard",
    description: "現行v1.0準拠のバランス基準",
    dark: Object.freeze({
      /** Neutral surfaces keep the baseline v1.0 subtle hue tint (1.0x) and lightness (0 offset). */
      surfaceTintMultiplier: 1.0,
      surfaceLightnessOffset: 0,
      accent: Object.freeze({
        saturationBoost: 0,
        minSaturation: 50,
        maxSaturation: 92,
        lightnessBoost: 3,
        minLightness: 52,
        maxLightness: 62,
        achromaticMinLightness: 58,
        achromaticMaxLightness: 70,
      }),
    }),
    light: Object.freeze({
      surfaceTintMultiplier: 1.0,
      surfaceLightnessOffset: 0,
      accent: Object.freeze({
        saturationBoost: 0,
        minSaturation: 50,
        maxSaturation: 92,
        lightnessBoost: 0,
        minLightness: 38,
        maxLightness: 49,
        achromaticMinLightness: 30,
        achromaticMaxLightness: 42,
      }),
    }),
  }),
  Object.freeze({
    /** High-chroma accent (72%-96%) paired with crisper, lower-tint surfaces for strong contrast. */
    key: "vivid",
    label: "ビビッド",
    title: "Vivid",
    description: "高彩度アクセントと引き締まった面の対比",
    dark: Object.freeze({
      /** Slightly deeper neutral surfaces with reduced tint so the vivid accent pops strongly. */
      surfaceTintMultiplier: 0.65,
      surfaceLightnessOffset: -1.5,
      accent: Object.freeze({
        saturationBoost: 16,
        minSaturation: 76,
        maxSaturation: 96,
        lightnessBoost: 5,
        minLightness: 52,
        maxLightness: 62,
        achromaticMinLightness: 68,
        achromaticMaxLightness: 78,
      }),
    }),
    light: Object.freeze({
      /** Cleaner, lower-tint backdrop so high-saturation accent carries maximum visual punch. */
      surfaceTintMultiplier: 0.55,
      surfaceLightnessOffset: 0.5,
      accent: Object.freeze({
        saturationBoost: 16,
        minSaturation: 76,
        maxSaturation: 96,
        lightnessBoost: -2,
        minLightness: 36,
        maxLightness: 48,
        achromaticMinLightness: 22,
        achromaticMaxLightness: 32,
      }),
    }),
  }),
  Object.freeze({
    /** Smoky low-saturation accent (26%-46%) and softened surface contrast for a calm editorial mood. */
    key: "muted",
    label: "くすみ",
    title: "Muted",
    description: "彩度を抑えたスモーキーな落ち着き",
    dark: Object.freeze({
      /** Slightly lifted charcoal surfaces with restrained tint for a smoky dark canvas. */
      surfaceTintMultiplier: 0.65,
      surfaceLightnessOffset: 1.5,
      accent: Object.freeze({
        saturationBoost: -35,
        minSaturation: 26,
        maxSaturation: 44,
        lightnessBoost: 0,
        minLightness: 50,
        maxLightness: 60,
        achromaticMinLightness: 50,
        achromaticMaxLightness: 58,
      }),
    }),
    light: Object.freeze({
      /** Slightly muted off-white canvas paired with dusty mid-dark accent tones. */
      surfaceTintMultiplier: 0.6,
      surfaceLightnessOffset: -1.5,
      accent: Object.freeze({
        saturationBoost: -35,
        minSaturation: 26,
        maxSaturation: 44,
        lightnessBoost: -3,
        minLightness: 36,
        maxLightness: 46,
        achromaticMinLightness: 38,
        achromaticMaxLightness: 46,
      }),
    }),
  }),
  Object.freeze({
    /** Pastel-leaning higher lightness and moderate saturation while preserving dark-ink WCAG readability. */
    key: "soft",
    label: "やわらか",
    title: "Soft",
    description: "明度を高めたパステル寄りの優しい印象",
    dark: Object.freeze({
      /** Gently lifted and slightly richer hue-tinted surfaces paired with luminous pastel accents. */
      surfaceTintMultiplier: 1.25,
      surfaceLightnessOffset: 1.8,
      accent: Object.freeze({
        saturationBoost: -18,
        minSaturation: 44,
        maxSaturation: 66,
        lightnessBoost: 20,
        minLightness: 70,
        maxLightness: 80,
        achromaticMinLightness: 76,
        achromaticMaxLightness: 86,
      }),
    }),
    light: Object.freeze({
      /** Softly tinted light canvas with high-lightness pastel accent paired with dark ink (#0F172A). */
      surfaceTintMultiplier: 1.35,
      surfaceLightnessOffset: 0.5,
      accent: Object.freeze({
        saturationBoost: -16,
        minSaturation: 46,
        maxSaturation: 68,
        lightnessBoost: 24,
        minLightness: 74,
        maxLightness: 82,
        achromaticMinLightness: 76,
        achromaticMaxLightness: 84,
      }),
    }),
  }),
  Object.freeze({
    /** Near-achromatic palette (0%-14% saturation) retaining only a subtle whisper of the seed hue. */
    key: "mono",
    label: "モノトーン寄り",
    title: "Mono",
    description: "基準色の色相をわずかに残す無彩色ベース",
    dark: Object.freeze({
      /** Minimal hue tint (<= 8% saturation) with crisp pale silver-tinted accent and dark ink. */
      surfaceTintMultiplier: 0.35,
      surfaceLightnessOffset: -0.5,
      accent: Object.freeze({
        saturationBoost: -68,
        minSaturation: 6,
        maxSaturation: 12,
        lightnessBoost: 16,
        minLightness: 68,
        maxLightness: 78,
        achromaticMinLightness: 70,
        achromaticMaxLightness: 80,
      }),
    }),
    light: Object.freeze({
      /** Minimal hue tint with deep charcoal-tinted monochrome accent and white ink. */
      surfaceTintMultiplier: 0.3,
      surfaceLightnessOffset: 0,
      accent: Object.freeze({
        saturationBoost: -68,
        minSaturation: 6,
        maxSaturation: 12,
        lightnessBoost: -20,
        minLightness: 20,
        maxLightness: 30,
        achromaticMinLightness: 18,
        achromaticMaxLightness: 28,
      }),
    }),
  }),
  Object.freeze({
    /** Quiet OKLCH paper-and-ink backdrop delegating token synthesis to palette-oklch.js. */
    key: "paper",
    label: "紙とインク",
    title: "Paper",
    description: "ボタンが際立つ静かな配色",
    engine: "oklch",
  }),
]);

/**
 * Application-wide immutable configuration, schema constants, and color tuning
 * parameters. All magic numbers used across palette generation, formatting,
 * and persistence are centralized here.
 */
const PALETTE_CONFIG = Object.freeze({
  appName: "PoppoPalette",
  schemaVersion: "1.0",
  defaultSeedHex: "#2563EB",
  defaultMode: "dark",
  defaultVariant: "standard",
  storageKey: "poppopalette_history_v1",
  maxHistoryItems: 50,
  idPrefix: "pal",
  idRandomLength: 4,
  idRandomAlphabet: "abcdefghijklmnopqrstuvwxyz0123456789",
  aiPromptAlignmentWidth: 21,
  variants: PALETTE_VARIANTS,

  /**
   * WCAG 2.1 contrast candidate colors for text rendered over the accent color.
   */
  contrastCandidates: Object.freeze({
    lightText: "#FFFFFF",
    darkText: "#0F172A",
  }),

  /**
   * WCAG 2.1 sRGB linearization, luminance coefficients, and contrast safeguards.
   */
  wcagLuminance: Object.freeze({
    srgbThreshold: 0.04045,
    srgbLinearDivisor: 12.92,
    srgbOffset: 0.055,
    srgbScale: 1.055,
    srgbGamma: 2.4,
    redWeight: 0.2126,
    greenWeight: 0.7152,
    blueWeight: 0.0722,
    contrastOffset: 0.05,
    minimumTextContrast: 7.0,
    minimumMutedContrast: 4.5,
    minimumAccentContrast: 4.5,
    maxContrastAdjustSteps: 20,
    contrastLightnessStep: 1,
    accentLightnessClampMin: 12,
    accentLightnessClampMax: 90,
    surfaceLightnessClampMin: 4,
    surfaceLightnessClampMax: 99,
  }),

  /**
   * Base saturation and lightness curves for Dark and Light themes (v1.0 standard).
   * Variants modulate these base curves deterministically.
   */
  themeCurves: Object.freeze({
    achromaticSaturationThreshold: 10,
    dark: Object.freeze({
      bg: Object.freeze({ maxSaturation: 21, lightness: 7.5 }),
      surface: Object.freeze({ maxSaturation: 21, lightness: 12 }),
      surfaceHover: Object.freeze({ maxSaturation: 23, lightness: 17 }),
      border: Object.freeze({ maxSaturation: 22, lightness: 22.5 }),
      text: Object.freeze({ maxSaturation: 32, lightness: 96 }),
      textMuted: Object.freeze({ maxSaturation: 20, lightness: 66 }),
    }),
    light: Object.freeze({
      bg: Object.freeze({ maxSaturation: 26, lightness: 96.5 }),
      surface: Object.freeze({ maxSaturation: 0, lightness: 100 }),
      surfaceHover: Object.freeze({ maxSaturation: 30, lightness: 93 }),
      border: Object.freeze({ maxSaturation: 24, lightness: 85 }),
      text: Object.freeze({ maxSaturation: 32, lightness: 11 }),
      textMuted: Object.freeze({ maxSaturation: 18, lightness: 37 }),
    }),
  }),

  /**
   * Ordered token metadata shared by UI rendering, CSS export, and AI prompt
   * serialization so token order and descriptions stay consistent everywhere.
   */
  tokenDefinitions: Object.freeze([
    Object.freeze({
      key: "bg",
      cssVariable: "--color-bg",
      description: "ページ背景",
    }),
    Object.freeze({
      key: "surface",
      cssVariable: "--color-surface",
      description: "カード・パネル面",
    }),
    Object.freeze({
      key: "surfaceHover",
      cssVariable: "--color-surface-hover",
      description: "ホバー時の面",
    }),
    Object.freeze({
      key: "border",
      cssVariable: "--color-border",
      description: "境界線",
    }),
    Object.freeze({
      key: "text",
      cssVariable: "--color-text",
      description: "メインテキスト",
    }),
    Object.freeze({
      key: "textMuted",
      cssVariable: "--color-text-muted",
      description: "補助テキスト",
    }),
    Object.freeze({
      key: "accent",
      cssVariable: "--color-accent",
      description: "主要アクション・強調色",
    }),
    Object.freeze({
      key: "accentText",
      cssVariable: "--color-accent-text",
      description: "アクセント上の文字色",
    }),
  ]),

  /**
   * Curated quick preset colors for one-tap exploration.
   */
  quickPresets: Object.freeze([
    Object.freeze({ label: "Cobalt", hex: "#2563EB" }),
    Object.freeze({ label: "Teal", hex: "#0D9488" }),
    Object.freeze({ label: "Emerald", hex: "#16A34A" }),
    Object.freeze({ label: "Amber", hex: "#D97706" }),
    Object.freeze({ label: "Coral", hex: "#EA580C" }),
    Object.freeze({ label: "Rose", hex: "#E11D48" }),
    Object.freeze({ label: "Indigo", hex: "#4F46E5" }),
    Object.freeze({ label: "Slate", hex: "#475569" }),
  ]),
});

// === [LAYER 2: PURE LOGIC] ===

/**
 * @typedef {"dark" | "light"} PaletteMode
 */

/**
 * @typedef {"standard" | "vivid" | "muted" | "soft" | "mono" | "paper"} PaletteVariantKey
 */

/**
 * @typedef {Object} PaletteVariantDefinition
 * @property {PaletteVariantKey} key - Machine-readable variant identifier.
 * @property {string} label - Japanese UI label.
 * @property {string} title - Title-cased English label used in record names.
 * @property {string} description - Short description of the variant taste.
 * @property {Object} dark - Dark mode tuning profile.
 * @property {Object} light - Light mode tuning profile.
 */

/**
 * @typedef {Object} RgbColor
 * @property {number} red - Red channel in range [0, 255].
 * @property {number} green - Green channel in range [0, 255].
 * @property {number} blue - Blue channel in range [0, 255].
 */

/**
 * @typedef {Object} HslColor
 * @property {number} hue - Hue angle in degrees [0, 360).
 * @property {number} saturation - Saturation percentage [0, 100].
 * @property {number} lightness - Lightness percentage [0, 100].
 */

/**
 * @typedef {Object} PaletteTokens
 * @property {string} bg - Page background color (#RRGGBB).
 * @property {string} surface - Card and panel surface color (#RRGGBB).
 * @property {string} surfaceHover - Interactive hover surface color (#RRGGBB).
 * @property {string} border - Border and divider color (#RRGGBB).
 * @property {string} text - Primary foreground text color (#RRGGBB).
 * @property {string} textMuted - Secondary muted text color (#RRGGBB).
 * @property {string} accent - Primary action and highlight color (#RRGGBB).
 * @property {string} accentText - Accessible text color rendered on accent (#FFFFFF or #0F172A).
 */

/**
 * @typedef {Partial<PaletteTokens>} TokenOverrides
 */

/**
 * @typedef {Object} PaletteRecord
 * @property {string} version - Fixed schema version ("1.0").
 * @property {string} id - Unique identifier ("pal_YYYYMMDD_HHMMSS_rand").
 * @property {string} name - Human-readable label ("Poppo Dark [Muted] #E11D48").
 * @property {string} seedHex - Normalized uppercase seed color (#RRGGBB).
 * @property {PaletteMode} mode - Theme mode ("dark" or "light").
 * @property {PaletteVariantKey} variant - Palette taste variant key.
 * @property {TokenOverrides} [overrides] - Manually overridden token entries (empty object when unedited).
 * @property {PaletteTokens} tokens - Complete set of 8 UI color tokens.
 * @property {string} createdAt - ISO 8601 timestamp with local UTC offset.
 */

/**
 * @typedef {Object} GeneratePaletteOptions
 * @property {Date} [timestamp] - Explicit Date for deterministic ID and createdAt generation.
 * @property {string} [randomSuffix] - Explicit suffix for deterministic ID generation.
 */

/**
 * Clamps a numeric value into the closed interval [minimum, maximum].
 *
 * @param {number} value - Input number.
 * @param {number} minimum - Lower inclusive bound.
 * @param {number} maximum - Upper inclusive bound.
 * @returns {number} Clamped number.
 */
function clampNumber(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

/**
 * Pads a non-negative integer with leading zeros to the target width.
 *
 * @param {number} numericValue - Integer value to pad.
 * @param {number} targetLength - Desired minimum string length.
 * @returns {string} Zero-padded string.
 */
function padZero(numericValue, targetLength) {
  return String(Math.trunc(Math.abs(numericValue))).padStart(targetLength, "0");
}

/**
 * Checks whether a string represents a valid 6-digit hexadecimal color
 * (with or without a leading "#").
 *
 * @param {string} rawHex - Candidate HEX color string.
 * @returns {boolean} True when valid 6-digit HEX.
 */
function isValidHexColor(rawHex) {
  if (typeof rawHex !== "string") {
    return false;
  }
  const trimmedHex = rawHex.trim();
  return /^#?[0-9a-fA-F]{6}$/.test(trimmedHex);
}

/**
 * Normalizes a valid 6-digit HEX color into uppercase "#RRGGBB" format.
 * Returns null if the input is not a valid 6-digit HEX string.
 *
 * @param {string} rawHex - Candidate HEX color string.
 * @returns {string | null} Normalized "#RRGGBB" string or null.
 */
function normalizeHexColor(rawHex) {
  if (!isValidHexColor(rawHex)) {
    return null;
  }
  const strippedHex = rawHex.trim().replace(/^#/, "").toUpperCase();
  return `#${strippedHex}`;
}

/**
 * Normalizes a palette mode into strictly "dark" or "light".
 *
 * @param {string} rawMode - Candidate mode string.
 * @returns {PaletteMode} Validated palette mode.
 */
function normalizePaletteMode(rawMode) {
  return rawMode === "light" ? "light" : "dark";
}

/**
 * Resolves the Layer 2 Adventure pure module from Node CommonJS or browser globalThis.
 *
 * @returns {Object | null} Resolved PoppoPaletteAdventure API or null if unavailable.
 */
function resolveAdventureModule() {
  if (typeof require === "function" && typeof module !== "undefined" && module.exports) {
    return require("./palette-adventure.js");
  }
  if (typeof globalThis !== "undefined" && globalThis.PoppoPaletteAdventure) {
    return globalThis.PoppoPaletteAdventure;
  }
  return null;
}

/**
 * Checks whether a raw variant key belongs to the adventure plan namespace.
 *
 * @param {unknown} rawVariant - Candidate variant key.
 * @returns {boolean} True when rawVariant is a valid adventure variant key.
 */
function isAdventureVariantKey(rawVariant) {
  const adventureModule = resolveAdventureModule();
  return Boolean(adventureModule && adventureModule.isAdventureVariant(rawVariant));
}

/**
 * Normalizes a palette variant key into one of the 6 classic variants or a valid
 * adventure variant key. Unknown or missing values safely fall back to "standard".
 *
 * @param {unknown} rawVariant - Candidate variant key.
 * @returns {string} Validated variant key.
 */
function normalizePaletteVariant(rawVariant) {
  if (typeof rawVariant === "string") {
    const matchedVariant = PALETTE_VARIANTS.find((entry) => entry.key === rawVariant);
    if (matchedVariant) {
      return matchedVariant.key;
    }
    if (isAdventureVariantKey(rawVariant)) {
      return rawVariant;
    }
  }
  return PALETTE_CONFIG.defaultVariant;
}

/**
 * Retrieves the immutable variant definition for a classic or adventure variant key.
 *
 * @param {unknown} rawVariant - Candidate variant key.
 * @returns {PaletteVariantDefinition} Matching variant definition (defaults to standard).
 */
function getPaletteVariantDefinition(rawVariant) {
  const normalizedKey = normalizePaletteVariant(rawVariant);
  const classicMatch = PALETTE_VARIANTS.find((entry) => entry.key === normalizedKey);
  if (classicMatch) {
    return classicMatch;
  }
  const adventureModule = resolveAdventureModule();
  if (adventureModule && adventureModule.isAdventureVariant(normalizedKey)) {
    return adventureModule.getAdventureVariantDefinition(normalizedKey);
  }
  return PALETTE_VARIANTS[0];
}

/**
 * Converts a normalized "#RRGGBB" HEX color into RGB channels [0, 255].
 *
 * @param {string} hexColor - Valid HEX color string.
 * @returns {RgbColor} RGB channel object.
 */
function hexToRgb(hexColor) {
  const normalizedHex = normalizeHexColor(hexColor) || PALETTE_CONFIG.defaultSeedHex;
  const red = parseInt(normalizedHex.slice(1, 3), 16);
  const green = parseInt(normalizedHex.slice(3, 5), 16);
  const blue = parseInt(normalizedHex.slice(5, 7), 16);
  return { red, green, blue };
}

/**
 * Converts RGB channels [0, 255] into an uppercase "#RRGGBB" HEX string.
 *
 * @param {number} red - Red channel [0, 255].
 * @param {number} green - Green channel [0, 255].
 * @param {number} blue - Blue channel [0, 255].
 * @returns {string} Uppercase "#RRGGBB" string.
 */
function rgbToHex(red, green, blue) {
  const clampedRed = Math.round(clampNumber(red, 0, 255));
  const clampedGreen = Math.round(clampNumber(green, 0, 255));
  const clampedBlue = Math.round(clampNumber(blue, 0, 255));
  const redHex = clampedRed.toString(16).padStart(2, "0");
  const greenHex = clampedGreen.toString(16).padStart(2, "0");
  const blueHex = clampedBlue.toString(16).padStart(2, "0");
  return `#${redHex}${greenHex}${blueHex}`.toUpperCase();
}

/**
 * Converts a "#RRGGBB" HEX color into HSL coordinates.
 *
 * @param {string} hexColor - Valid HEX color string.
 * @returns {HslColor} HSL object (hue 0-360, saturation 0-100, lightness 0-100).
 */
function hexToHsl(hexColor) {
  const rgbColor = hexToRgb(hexColor);
  const redRatio = rgbColor.red / 255;
  const greenRatio = rgbColor.green / 255;
  const blueRatio = rgbColor.blue / 255;

  const maxChannel = Math.max(redRatio, greenRatio, blueRatio);
  const minChannel = Math.min(redRatio, greenRatio, blueRatio);
  const channelDelta = maxChannel - minChannel;
  const lightnessRatio = (maxChannel + minChannel) / 2;

  let hueDegrees = 0;
  let saturationRatio = 0;

  if (channelDelta !== 0) {
    saturationRatio =
      lightnessRatio > 0.5
        ? channelDelta / (2 - maxChannel - minChannel)
        : channelDelta / (maxChannel + minChannel);

    if (maxChannel === redRatio) {
      hueDegrees = ((greenRatio - blueRatio) / channelDelta + (greenRatio < blueRatio ? 6 : 0)) * 60;
    } else if (maxChannel === greenRatio) {
      hueDegrees = ((blueRatio - redRatio) / channelDelta + 2) * 60;
    } else {
      hueDegrees = ((redRatio - greenRatio) / channelDelta + 4) * 60;
    }
  }

  return {
    hue: ((hueDegrees % 360) + 360) % 360,
    saturation: saturationRatio * 100,
    lightness: lightnessRatio * 100,
  };
}

/**
 * Helper converting a single HSL hue sector to an sRGB channel ratio [0, 1].
 *
 * @param {number} lowerBound - Intermediate lower value p.
 * @param {number} upperBound - Intermediate upper value q.
 * @param {number} shiftedHue - Hue fraction shifted for the target channel.
 * @returns {number} Channel ratio in [0, 1].
 */
function hueToRgbChannel(lowerBound, upperBound, shiftedHue) {
  let normalizedHue = shiftedHue;
  if (normalizedHue < 0) {
    normalizedHue += 1;
  }
  if (normalizedHue > 1) {
    normalizedHue -= 1;
  }
  if (normalizedHue < 1 / 6) {
    return lowerBound + (upperBound - lowerBound) * 6 * normalizedHue;
  }
  if (normalizedHue < 1 / 2) {
    return upperBound;
  }
  if (normalizedHue < 2 / 3) {
    return lowerBound + (upperBound - lowerBound) * (2 / 3 - normalizedHue) * 6;
  }
  return lowerBound;
}

/**
 * Converts HSL coordinates into an uppercase "#RRGGBB" HEX string.
 *
 * @param {number} hue - Hue angle in degrees [0, 360).
 * @param {number} saturation - Saturation percentage [0, 100].
 * @param {number} lightness - Lightness percentage [0, 100].
 * @returns {string} Uppercase "#RRGGBB" string.
 */
function hslToHex(hue, saturation, lightness) {
  const normalizedHue = (((hue % 360) + 360) % 360) / 360;
  const normalizedSaturation = clampNumber(saturation, 0, 100) / 100;
  const normalizedLightness = clampNumber(lightness, 0, 100) / 100;

  if (normalizedSaturation === 0) {
    const grayChannel = normalizedLightness * 255;
    return rgbToHex(grayChannel, grayChannel, grayChannel);
  }

  const upperBound =
    normalizedLightness < 0.5
      ? normalizedLightness * (1 + normalizedSaturation)
      : normalizedLightness + normalizedSaturation - normalizedLightness * normalizedSaturation;
  const lowerBound = 2 * normalizedLightness - upperBound;

  const redRatio = hueToRgbChannel(lowerBound, upperBound, normalizedHue + 1 / 3);
  const greenRatio = hueToRgbChannel(lowerBound, upperBound, normalizedHue);
  const blueRatio = hueToRgbChannel(lowerBound, upperBound, normalizedHue - 1 / 3);

  return rgbToHex(redRatio * 255, greenRatio * 255, blueRatio * 255);
}

/**
 * Linearizes a single 8-bit sRGB color channel according to WCAG 2.1.
 *
 * @param {number} channelValue - Channel value in range [0, 255].
 * @returns {number} Linearized luminance component in [0, 1].
 */
function linearizeSrgbChannel(channelValue) {
  const { srgbThreshold, srgbLinearDivisor, srgbOffset, srgbScale, srgbGamma } =
    PALETTE_CONFIG.wcagLuminance;
  const normalizedChannel = clampNumber(channelValue, 0, 255) / 255;
  if (normalizedChannel <= srgbThreshold) {
    return normalizedChannel / srgbLinearDivisor;
  }
  return Math.pow((normalizedChannel + srgbOffset) / srgbScale, srgbGamma);
}

/**
 * Computes WCAG 2.1 relative luminance for a "#RRGGBB" color.
 *
 * @param {string} hexColor - Valid HEX color string.
 * @returns {number} Relative luminance in range [0, 1].
 */
function getRelativeLuminance(hexColor) {
  const rgbColor = hexToRgb(hexColor);
  const { redWeight, greenWeight, blueWeight } = PALETTE_CONFIG.wcagLuminance;
  const linearRed = linearizeSrgbChannel(rgbColor.red);
  const linearGreen = linearizeSrgbChannel(rgbColor.green);
  const linearBlue = linearizeSrgbChannel(rgbColor.blue);
  return redWeight * linearRed + greenWeight * linearGreen + blueWeight * linearBlue;
}

/**
 * Computes the WCAG 2.1 contrast ratio between two "#RRGGBB" colors.
 *
 * @param {string} firstHex - First HEX color string.
 * @param {string} secondHex - Second HEX color string.
 * @returns {number} Contrast ratio in range [1, 21].
 */
function getContrastRatio(firstHex, secondHex) {
  const firstLuminance = getRelativeLuminance(firstHex);
  const secondLuminance = getRelativeLuminance(secondHex);
  const lighterLuminance = Math.max(firstLuminance, secondLuminance);
  const darkerLuminance = Math.min(firstLuminance, secondLuminance);
  const { contrastOffset } = PALETTE_CONFIG.wcagLuminance;
  return (lighterLuminance + contrastOffset) / (darkerLuminance + contrastOffset);
}

/**
 * Selects the WCAG-optimal foreground text color ("#FFFFFF" or "#0F172A")
 * for a given background HEX color based on relative luminance contrast ratio.
 *
 * @param {string} backgroundHex - Background HEX color string.
 * @returns {string} "#FFFFFF" or "#0F172A".
 */
function getContrastText(backgroundHex) {
  const { lightText, darkText } = PALETTE_CONFIG.contrastCandidates;
  const contrastWithLight = getContrastRatio(backgroundHex, lightText);
  const contrastWithDark = getContrastRatio(backgroundHex, darkText);
  return contrastWithLight >= contrastWithDark ? lightText : darkText;
}

/**
 * Nudges a foreground color's lightness deterministically until it meets the
 * target WCAG contrast ratio against both bg and surface backgrounds.
 *
 * @param {number} hue - Hue angle in degrees.
 * @param {number} saturation - Saturation percentage.
 * @param {number} initialLightness - Starting lightness percentage.
 * @param {string} bgHex - Page background color.
 * @param {string} surfaceHex - Card surface color.
 * @param {number} minimumContrast - Required WCAG contrast ratio.
 * @param {number} lightnessDirection - +1 to lighten (dark mode), -1 to darken (light mode).
 * @returns {string} WCAG-compliant HEX color.
 */
function ensureForegroundContrast(
  hue,
  saturation,
  initialLightness,
  bgHex,
  surfaceHex,
  minimumContrast,
  lightnessDirection
) {
  const { maxContrastAdjustSteps, contrastLightnessStep } = PALETTE_CONFIG.wcagLuminance;
  let candidateLightness = initialLightness;
  let candidateHex = hslToHex(hue, saturation, candidateLightness);

  for (let stepIndex = 0; stepIndex < maxContrastAdjustSteps; stepIndex += 1) {
    const contrastAgainstBg = getContrastRatio(candidateHex, bgHex);
    const contrastAgainstSurface = getContrastRatio(candidateHex, surfaceHex);
    if (contrastAgainstBg >= minimumContrast && contrastAgainstSurface >= minimumContrast) {
      break;
    }
    candidateLightness = clampNumber(
      candidateLightness + lightnessDirection * contrastLightnessStep,
      0,
      100
    );
    candidateHex = hslToHex(hue, saturation, candidateLightness);
  }

  return candidateHex;
}

/**
 * Resolves the Layer 2 OKLCH pure module from Node CommonJS or browser globalThis.
 *
 * @returns {{ generatePaperTokens: Function }} Resolved PoppoPaletteOklch API.
 */
function resolveOklchModule() {
  if (typeof require === "function" && typeof module !== "undefined" && module.exports) {
    return require("./palette-oklch.js");
  }
  if (typeof globalThis !== "undefined" && globalThis.PoppoPaletteOklch) {
    return globalThis.PoppoPaletteOklch;
  }
  throw new Error("PoppoPaletteOklch module is required for the 'paper' variant.");
}

/**
 * Generates the 8 UI color tokens from a seed color, theme mode, and taste variant.
 * Delegates "paper" to palette-oklch.js; existing 5 variants retain exact HSL curves.
 *
 * @param {string} seedHex - Seed color in "#RRGGBB" format.
 * @param {PaletteMode} mode - Theme mode ("dark" or "light").
 * @param {PaletteVariantKey} [variant="standard"] - Taste variant key.
 * @returns {PaletteTokens} Generated UI token map.
 */
function generatePaletteTokens(seedHex, mode, variant = PALETTE_CONFIG.defaultVariant) {
  const normalizedSeed = normalizeHexColor(seedHex) || PALETTE_CONFIG.defaultSeedHex;
  const normalizedMode = normalizePaletteMode(mode);
  const normalizedVariant = normalizePaletteVariant(variant);
  const variantDefinition = getPaletteVariantDefinition(normalizedVariant);

  if (variantDefinition.key === "paper") {
    const oklchModule = resolveOklchModule();
    return oklchModule.generatePaperTokens(
      normalizedSeed,
      normalizedMode,
      getContrastRatio,
      getContrastText
    );
  }

  if (isAdventureVariantKey(normalizedVariant)) {
    const adventureModule = resolveAdventureModule();
    return adventureModule.generateAdventureTokens(
      normalizedSeed,
      normalizedMode,
      normalizedVariant,
      getContrastRatio,
      getContrastText
    );
  }

  const variantProfile = variantDefinition[normalizedMode];
  const baseCurve = PALETTE_CONFIG.themeCurves[normalizedMode];
  const seedHsl = hexToHsl(normalizedSeed);
  const isAchromatic =
    seedHsl.saturation <= PALETTE_CONFIG.themeCurves.achromaticSaturationThreshold;
  const {
    minimumTextContrast,
    minimumMutedContrast,
    minimumAccentContrast,
    maxContrastAdjustSteps,
    contrastLightnessStep,
    accentLightnessClampMin,
    accentLightnessClampMax,
    surfaceLightnessClampMin,
    surfaceLightnessClampMax,
  } = PALETTE_CONFIG.wcagLuminance;

  const deriveSurfaceHex = (tokenCurve, applyOffset) => {
    const scaledMaxSaturation = tokenCurve.maxSaturation * variantProfile.surfaceTintMultiplier;
    const derivedSaturation = isAchromatic
      ? 0
      : Math.min(seedHsl.saturation, scaledMaxSaturation);
    const derivedLightness = applyOffset
      ? clampNumber(
          tokenCurve.lightness + variantProfile.surfaceLightnessOffset,
          surfaceLightnessClampMin,
          surfaceLightnessClampMax
        )
      : tokenCurve.lightness;
    return hslToHex(seedHsl.hue, derivedSaturation, derivedLightness);
  };

  const bgHex = deriveSurfaceHex(baseCurve.bg, true);
  const surfaceHex =
    normalizedMode === "light"
      ? deriveSurfaceHex(baseCurve.surface, false)
      : deriveSurfaceHex(baseCurve.surface, true);
  const surfaceHoverHex = deriveSurfaceHex(baseCurve.surfaceHover, true);
  const borderHex = deriveSurfaceHex(baseCurve.border, true);

  const textDirection = normalizedMode === "dark" ? 1 : -1;
  const textSaturation = isAchromatic
    ? 0
    : Math.min(seedHsl.saturation, baseCurve.text.maxSaturation * variantProfile.surfaceTintMultiplier);
  const textMutedSaturation = isAchromatic
    ? 0
    : Math.min(
        seedHsl.saturation,
        baseCurve.textMuted.maxSaturation * variantProfile.surfaceTintMultiplier
      );

  const textHex = ensureForegroundContrast(
    seedHsl.hue,
    textSaturation,
    baseCurve.text.lightness,
    bgHex,
    surfaceHex,
    minimumTextContrast,
    textDirection
  );
  const textMutedHex = ensureForegroundContrast(
    seedHsl.hue,
    textMutedSaturation,
    baseCurve.textMuted.lightness,
    bgHex,
    surfaceHex,
    minimumMutedContrast,
    textDirection
  );

  const accentCurve = variantProfile.accent;
  const accentSaturation = isAchromatic
    ? Math.min(seedHsl.saturation, accentCurve.maxSaturation)
    : clampNumber(
        seedHsl.saturation + accentCurve.saturationBoost,
        accentCurve.minSaturation,
        accentCurve.maxSaturation
      );
  const accentLightness = isAchromatic
    ? clampNumber(
        seedHsl.lightness,
        accentCurve.achromaticMinLightness,
        accentCurve.achromaticMaxLightness
      )
    : clampNumber(
        seedHsl.lightness + accentCurve.lightnessBoost,
        accentCurve.minLightness,
        accentCurve.maxLightness
      );

  let adjustedAccentLightness = accentLightness;
  let accentHex = hslToHex(seedHsl.hue, accentSaturation, adjustedAccentLightness);
  let accentTextHex = getContrastText(accentHex);

  const adjustDirection =
    accentTextHex === PALETTE_CONFIG.contrastCandidates.lightText
      ? -contrastLightnessStep
      : contrastLightnessStep;

  for (let stepIndex = 0; stepIndex < maxContrastAdjustSteps; stepIndex += 1) {
    if (getContrastRatio(accentHex, accentTextHex) >= minimumAccentContrast) {
      break;
    }
    adjustedAccentLightness = clampNumber(
      adjustedAccentLightness + adjustDirection,
      accentLightnessClampMin,
      accentLightnessClampMax
    );
    accentHex = hslToHex(seedHsl.hue, accentSaturation, adjustedAccentLightness);
    accentTextHex = getContrastText(accentHex);
  }

  return {
    bg: bgHex,
    surface: surfaceHex,
    surfaceHover: surfaceHoverHex,
    border: borderHex,
    text: textHex,
    textMuted: textMutedHex,
    accent: accentHex,
    accentText: accentTextHex,
  };
}

/**
 * Formats a Date instance into an ISO 8601 timestamp with local timezone offset
 * (for example: "2026-12-28T20:00:00+09:00").
 *
 * @param {Date} date - Source Date object.
 * @returns {string} ISO 8601 local timestamp string.
 */
function formatIsoLocalTimestamp(date) {
  const year = padZero(date.getFullYear(), 4);
  const month = padZero(date.getMonth() + 1, 2);
  const day = padZero(date.getDate(), 2);
  const hours = padZero(date.getHours(), 2);
  const minutes = padZero(date.getMinutes(), 2);
  const seconds = padZero(date.getSeconds(), 2);

  const offsetMinutesTotal = -date.getTimezoneOffset();
  const offsetSign = offsetMinutesTotal >= 0 ? "+" : "-";
  const offsetHours = padZero(Math.floor(Math.abs(offsetMinutesTotal) / 60), 2);
  const offsetMinutes = padZero(Math.abs(offsetMinutesTotal) % 60, 2);

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${offsetSign}${offsetHours}:${offsetMinutes}`;
}

/**
 * Creates a short lowercase alphanumeric random suffix for palette IDs.
 *
 * @param {number} length - Number of characters to produce.
 * @returns {string} Random lowercase alphanumeric string.
 */
function createRandomSuffix(length) {
  const alphabet = PALETTE_CONFIG.idRandomAlphabet;
  let suffix = "";
  for (let index = 0; index < length; index += 1) {
    const randomIndex = Math.floor(Math.random() * alphabet.length);
    suffix += alphabet.charAt(randomIndex);
  }
  return suffix;
}

/**
 * Checks whether a value is a valid Date object (safe across JS realms).
 *
 * @param {unknown} candidate - Candidate date value.
 * @returns {boolean} True when candidate is a valid Date instance.
 */
function isValidDateInstance(candidate) {
  return (
    Object.prototype.toString.call(candidate) === "[object Date]" &&
    !Number.isNaN(/** @type {Date} */ (candidate).getTime())
  );
}

/**
 * Generates a schema-compliant palette ID ("pal_YYYYMMDD_HHMMSS_rand").
 *
 * @param {Date} [date] - Date used for the timestamp segment.
 * @param {string} [randomSuffix] - Optional fixed suffix for deterministic output.
 * @returns {string} Formatted palette identifier.
 */
function generatePaletteId(date, randomSuffix) {
  const targetDate = isValidDateInstance(date) ? date : new Date();
  const datePart = `${padZero(targetDate.getFullYear(), 4)}${padZero(
    targetDate.getMonth() + 1,
    2
  )}${padZero(targetDate.getDate(), 2)}`;
  const timePart = `${padZero(targetDate.getHours(), 2)}${padZero(
    targetDate.getMinutes(),
    2
  )}${padZero(targetDate.getSeconds(), 2)}`;
  const suffixPart =
    typeof randomSuffix === "string" && randomSuffix.length > 0
      ? randomSuffix
      : createRandomSuffix(PALETTE_CONFIG.idRandomLength);

  return `${PALETTE_CONFIG.idPrefix}_${datePart}_${timePart}_${suffixPart}`;
}

/**
 * Builds the standardized display name for a palette record including mode and
 * taste variant (for example: "Poppo Dark [Muted] #E11D48").
 *
 * @param {string} seedHex - Normalized uppercase "#RRGGBB" color.
 * @param {PaletteMode} mode - Theme mode ("dark" or "light").
 * @param {PaletteVariantKey} [variant="standard"] - Taste variant key.
 * @returns {string} Palette display name.
 */
function buildPaletteName(seedHex, mode, variant = PALETTE_CONFIG.defaultVariant) {
  const normalizedSeed = normalizeHexColor(seedHex) || PALETTE_CONFIG.defaultSeedHex;
  const normalizedMode = normalizePaletteMode(mode);
  const variantDefinition = getPaletteVariantDefinition(variant);
  const capitalizedMode = normalizedMode === "light" ? "Light" : "Dark";
  return `Poppo ${capitalizedMode} [${variantDefinition.title}] ${normalizedSeed}`;
}

/**
 * Generates a complete, schema v1.0 compliant palette record from a seed color,
 * theme mode, and taste variant. Missing or invalid variants fall back to "standard".
 *
 * @param {string} seedHex - Seed HEX color string.
 * @param {PaletteMode} mode - Theme mode ("dark" or "light").
 * @param {PaletteVariantKey | GeneratePaletteOptions} [variant="standard"] - Taste variant key (or legacy options object).
 * @param {GeneratePaletteOptions} [options] - Optional overrides for deterministic tests.
 * @returns {PaletteRecord} Complete palette record.
 */
function generatePalette(seedHex, mode, variant = PALETTE_CONFIG.defaultVariant, options) {
  let resolvedVariantInput = variant;
  let resolvedOptions = options;
  if (variant && typeof variant === "object") {
    resolvedOptions = /** @type {GeneratePaletteOptions} */ (variant);
    resolvedVariantInput = PALETTE_CONFIG.defaultVariant;
  }

  const normalizedSeed = normalizeHexColor(seedHex) || PALETTE_CONFIG.defaultSeedHex;
  const normalizedMode = normalizePaletteMode(mode);
  const normalizedVariant = normalizePaletteVariant(resolvedVariantInput);
  const timestamp =
    resolvedOptions && isValidDateInstance(resolvedOptions.timestamp)
      ? resolvedOptions.timestamp
      : new Date();
  const randomSuffix = resolvedOptions ? resolvedOptions.randomSuffix : undefined;

  return {
    version: PALETTE_CONFIG.schemaVersion,
    id: generatePaletteId(timestamp, randomSuffix),
    name: buildPaletteName(normalizedSeed, normalizedMode, normalizedVariant),
    seedHex: normalizedSeed,
    mode: normalizedMode,
    variant: normalizedVariant,
    overrides: {},
    tokens: generatePaletteTokens(normalizedSeed, normalizedMode, normalizedVariant),
    createdAt: formatIsoLocalTimestamp(timestamp),
  };
}

/**
 * Generates all 6 taste variants for a seed color and mode in the fixed order
 * defined by PALETTE_VARIANTS (standard, vivid, muted, soft, mono, paper).
 *
 * @param {string} seedHex - Seed HEX color string.
 * @param {PaletteMode} mode - Theme mode ("dark" or "light").
 * @param {GeneratePaletteOptions} [options] - Optional overrides for deterministic tests.
 * @returns {PaletteRecord[]} Ordered array of 6 palette records.
 */
function generatePaletteVariants(seedHex, mode, options) {
  return PALETTE_VARIANTS.map((variantDefinition) =>
    generatePalette(seedHex, mode, variantDefinition.key, options)
  );
}

/**
 * Generates the 4 adventure palette records (3 static plans + 1 deterministic
 * surprise plan) for a seed color and theme mode.
 *
 * @param {string} seedHex - Seed HEX color string.
 * @param {PaletteMode} mode - Theme mode ("dark" or "light").
 * @param {string} [surpriseVariant] - Explicit deterministic adv_surprise_* key.
 * @param {GeneratePaletteOptions} [options] - Optional overrides for deterministic tests.
 * @returns {PaletteRecord[]} Ordered array of 4 adventure palette records.
 */
function generateAdventurePaletteVariants(seedHex, mode, surpriseVariant, options) {
  const adventureModule = resolveAdventureModule();
  if (!adventureModule) {
    return [];
  }
  const activeSurpriseKey = adventureModule.isSurpriseVariant(surpriseVariant)
    ? surpriseVariant
    : adventureModule.DEFAULT_SURPRISE_VARIANT;
  const keys = [
    ...adventureModule.ADVENTURE_STATIC_VARIANTS.map((entry) => entry.key),
    activeSurpriseKey,
  ];
  return keys.map((variantKey) => generatePalette(seedHex, mode, variantKey, options));
}

/**
 * Filters and normalizes a raw token overrides object so only valid 6-digit HEX
 * entries belonging to the 8 canonical token keys remain in deterministic order.
 *
 * @param {unknown} rawOverrides - Candidate overrides map.
 * @returns {TokenOverrides} Sanitized uppercase "#RRGGBB" overrides map.
 */
function sanitizeTokenOverrides(rawOverrides) {
  /** @type {TokenOverrides} */
  const sanitizedOverrides = {};
  if (!rawOverrides || typeof rawOverrides !== "object") {
    return sanitizedOverrides;
  }
  const sourceRecord = /** @type {Record<string, unknown>} */ (rawOverrides);
  PALETTE_CONFIG.tokenDefinitions.forEach((definition) => {
    const candidateValue = sourceRecord[definition.key];
    if (typeof candidateValue === "string") {
      const normalizedHex = normalizeHexColor(candidateValue);
      if (normalizedHex) {
        sanitizedOverrides[definition.key] = normalizedHex;
      }
    }
  });
  return sanitizedOverrides;
}

/**
 * Checks whether a token overrides object contains at least one valid override.
 *
 * @param {unknown} overrides - Candidate overrides map.
 * @returns {boolean} True when one or more valid token overrides exist.
 */
function hasTokenOverrides(overrides) {
  return Object.keys(sanitizeTokenOverrides(overrides)).length > 0;
}

/**
 * Produces a deterministic JSON string representing token overrides in fixed
 * token definition order for reliable equality comparisons.
 *
 * @param {unknown} overrides - Candidate overrides map.
 * @returns {string} Canonical JSON serialization of overrides (e.g. "{}").
 */
function serializeCanonicalOverrides(overrides) {
  return JSON.stringify(sanitizeTokenOverrides(overrides));
}

/**
 * Ensures a palette record name carries the " (Custom)" suffix if and only if
 * the palette has active token overrides.
 *
 * @param {string} paletteName - Base or previously suffixed palette name.
 * @param {boolean} isCustomized - Whether active token overrides are present.
 * @returns {string} Normalized palette display name.
 */
function applyCustomNameSuffix(paletteName, isCustomized) {
  const cleanName =
    typeof paletteName === "string" ? paletteName.replace(/\s+\(Custom\)$/, "") : "";
  return isCustomized ? `${cleanName} (Custom)` : cleanName;
}

/**
 * Immutably applies manual per-token HEX overrides onto a base PaletteRecord.
 *
 * - Unknown keys, invalid HEX values, and entries identical to the base token
 *   value are excluded from `overrides`.
 * - When `accent` is overridden without an explicit `accentText` override,
 *   `tokens.accentText` is automatically recalculated via `getContrastText`.
 * - When `accentText` is explicitly overridden, the user-supplied value wins.
 *
 * @param {PaletteRecord} basePalette - Base generated palette record.
 * @param {TokenOverrides | Record<string, unknown> | null | undefined} overrides - Manual token overrides.
 * @returns {PaletteRecord} New palette record with merged tokens and normalized overrides.
 */
function applyTokenOverrides(basePalette, overrides) {
  const mergedTokens = {
    bg: basePalette.tokens.bg,
    surface: basePalette.tokens.surface,
    surfaceHover: basePalette.tokens.surfaceHover,
    border: basePalette.tokens.border,
    text: basePalette.tokens.text,
    textMuted: basePalette.tokens.textMuted,
    accent: basePalette.tokens.accent,
    accentText: basePalette.tokens.accentText,
  };

  const candidateOverrides = sanitizeTokenOverrides(overrides);
  /** @type {TokenOverrides} */
  const normalizedOverrides = {};

  PALETTE_CONFIG.tokenDefinitions.forEach((definition) => {
    if (definition.key === "accentText") {
      return;
    }
    const candidateHex = candidateOverrides[definition.key];
    if (candidateHex && candidateHex !== mergedTokens[definition.key]) {
      normalizedOverrides[definition.key] = candidateHex;
      mergedTokens[definition.key] = candidateHex;
    }
  });

  const hasAccentOverride = Object.prototype.hasOwnProperty.call(normalizedOverrides, "accent");
  const autoAccentText = hasAccentOverride
    ? getContrastText(mergedTokens.accent)
    : mergedTokens.accentText;

  const candidateAccentText = candidateOverrides.accentText;
  if (candidateAccentText) {
    if (candidateAccentText !== autoAccentText) {
      normalizedOverrides.accentText = candidateAccentText;
      mergedTokens.accentText = candidateAccentText;
    } else {
      mergedTokens.accentText = autoAccentText;
    }
  } else if (hasAccentOverride) {
    mergedTokens.accentText = autoAccentText;
  }

  const isCustomized = Object.keys(normalizedOverrides).length > 0;

  return {
    ...basePalette,
    version: PALETTE_CONFIG.schemaVersion,
    name: applyCustomNameSuffix(basePalette.name, isCustomized),
    variant: normalizePaletteVariant(basePalette.variant),
    overrides: normalizedOverrides,
    tokens: mergedTokens,
  };
}

/**
 * Determines whether two palette records share the same seed color and mode.
 * Retained for backward compatibility.
 *
 * @param {PaletteRecord | null | undefined} firstRecord - First palette record.
 * @param {PaletteRecord | null | undefined} secondRecord - Second palette record.
 * @returns {boolean} True when both records exist and match on (seedHex, mode).
 */
function isSamePaletteSeedAndMode(firstRecord, secondRecord) {
  if (!firstRecord || !secondRecord) {
    return false;
  }
  return firstRecord.seedHex === secondRecord.seedHex && firstRecord.mode === secondRecord.mode;
}

/**
 * Determines whether two palette records share the exact
 * (seedHex, mode, variant, canonical overrides) 4-tuple identity.
 * Legacy records missing `variant` or `overrides` fall back to "standard" and "{}".
 *
 * @param {PaletteRecord | null | undefined} firstRecord - First palette record.
 * @param {PaletteRecord | null | undefined} secondRecord - Second palette record.
 * @returns {boolean} True when both records match on all 4 identity components.
 */
function isSamePaletteKey(firstRecord, secondRecord) {
  if (!firstRecord || !secondRecord) {
    return false;
  }
  return (
    firstRecord.seedHex === secondRecord.seedHex &&
    firstRecord.mode === secondRecord.mode &&
    normalizePaletteVariant(firstRecord.variant) === normalizePaletteVariant(secondRecord.variant) &&
    serializeCanonicalOverrides(firstRecord.overrides) ===
      serializeCanonicalOverrides(secondRecord.overrides)
  );
}

// === [MODULE EXPORT FOR NODE / TEST ENVIRONMENTS] ===
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PALETTE_VARIANTS,
    PALETTE_CONFIG,
    clampNumber,
    isValidHexColor,
    normalizeHexColor,
    normalizePaletteMode,
    normalizePaletteVariant,
    isAdventureVariantKey,
    getPaletteVariantDefinition,
    hexToRgb,
    rgbToHex,
    hexToHsl,
    hslToHex,
    getRelativeLuminance,
    getContrastRatio,
    getContrastText,
    generatePaletteTokens,
    formatIsoLocalTimestamp,
    generatePaletteId,
    buildPaletteName,
    generatePalette,
    generatePaletteVariants,
    generateAdventurePaletteVariants,
    sanitizeTokenOverrides,
    hasTokenOverrides,
    serializeCanonicalOverrides,
    applyCustomNameSuffix,
    applyTokenOverrides,
    isSamePaletteSeedAndMode,
    isSamePaletteKey,
  };
}
