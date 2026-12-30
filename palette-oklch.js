/**
 * @file palette-oklch.js
 * @layer LAYER 2 (OKLCH Pure Logic)
 * @responsibility Perceptual OKLCH <-> sRGB conversion with gamut chroma clamping, >= 3.0:1 accent-vs-surface contrast solver, and "Paper & Ink (paper)" 8-token generator.
 * @inputs Seed color (#RRGGBB), theme mode ("dark" | "light"), OKLCH coordinates, and injected WCAG contrast helper functions.
 * @outputs Uppercase #RRGGBB colors, OklchColor objects, and PaletteTokens for "paper" via globalThis.PoppoPaletteOklch and CommonJS module.exports.
 * @dependencies None (pure math module; zero browser, DOM, or storage dependencies).
 */

// === [LAYER 2: OKLCH PURE LOGIC] ===

(function initializePoppoPaletteOklch(globalScope) {
  /**
   * Constants for sRGB transfer, gamut binary search, >= 3.0:1 accent search,
   * and "Paper & Ink (paper)" OKLCH neutral ramps.
   */
  const OKLCH_CONFIG = Object.freeze({
    /** Standard IEC 61966-2-1 sRGB <-> Linear RGB transfer thresholds. */
    srgbToLinearThreshold: 0.04045,
    linearToSrgbThreshold: 0.0031308,
    srgbLinearFactor: 12.92,
    srgbOffset: 0.055,
    srgbScale: 1.055,
    srgbGamma: 2.4,

    /** Tolerance and iterations for binary-searching max in-gamut chroma C. */
    gamutEpsilon: 1e-6,
    gamutSearchIterations: 24,

    /** Chroma below 0.02 is treated as neutral gray to prevent hue drift. */
    achromaticChromaThreshold: 0.02,

    /** WCAG 2.1 targets: >= 3.0:1 accent vs bg/surface, >= 4.5:1 accentText vs accent. */
    minSurfaceContrast: 3.0,
    minAccentTextContrast: 4.5,

    /** Fine lightness step for deterministic accent contrast search. */
    searchStep: 0.005,
    minSearchLightness: 0.02,
    maxSearchLightness: 0.98,

    /** Dark uses pure neutral charcoal (C=0); Light uses warm paper white (h=95, C=0.006). */
    paperRamps: Object.freeze({
      dark: Object.freeze({
        hue: 0,
        chroma: 0,
        bg: 0.12,
        surface: 0.135,
        surfaceHover: 0.19,
        border: 0.46,
        text: 0.97,
        textMuted: 0.68,
      }),
      light: Object.freeze({
        hue: 95,
        chroma: 0.006,
        bg: 0.992,
        surface: 0.992,
        surfaceHover: 0.95,
        border: 0.72,
        text: 0.15,
        textMuted: 0.45,
      }),
    }),
  });

  /**
   * @typedef {Object} OklchColor
   * @property {number} l - Perceptual lightness in [0, 1].
   * @property {number} c - Chroma (>= 0).
   * @property {number} h - Hue angle in degrees [0, 360).
   */

  function clampValue(value, minimum, maximum) {
    return Math.min(Math.max(value, minimum), maximum);
  }

  function normalizeHex(rawHex) {
    if (typeof rawHex !== "string") {
      return "#000000";
    }
    const trimmed = rawHex.trim();
    return /^#?[0-9a-fA-F]{6}$/.test(trimmed)
      ? `#${trimmed.replace(/^#/, "").toUpperCase()}`
      : "#000000";
  }

  function srgbToLinear(srgbChannel) {
    const { srgbToLinearThreshold, srgbLinearFactor, srgbOffset, srgbScale, srgbGamma } =
      OKLCH_CONFIG;
    return srgbChannel <= srgbToLinearThreshold
      ? srgbChannel / srgbLinearFactor
      : Math.pow((srgbChannel + srgbOffset) / srgbScale, srgbGamma);
  }

  function linearToSrgb(linearChannel) {
    const { linearToSrgbThreshold, srgbLinearFactor, srgbOffset, srgbScale, srgbGamma } =
      OKLCH_CONFIG;
    const clamped = clampValue(linearChannel, 0, 1);
    return clamped <= linearToSrgbThreshold
      ? clamped * srgbLinearFactor
      : srgbScale * Math.pow(clamped, 1 / srgbGamma) - srgbOffset;
  }

  function oklchToLinearRgb(lightness, chroma, hueDegrees) {
    const radians = (hueDegrees * Math.PI) / 180;
    const labA = chroma * Math.cos(radians);
    const labB = chroma * Math.sin(radians);
    const lPrime = lightness + 0.3963377774 * labA + 0.2158037573 * labB;
    const mPrime = lightness - 0.1055613458 * labA - 0.0638541728 * labB;
    const sPrime = lightness - 0.0894841775 * labA - 1.291485548 * labB;
    const lCube = lPrime * lPrime * lPrime;
    const mCube = mPrime * mPrime * mPrime;
    const sCube = sPrime * sPrime * sPrime;
    return {
      red: 4.0767416621 * lCube - 3.3077115913 * mCube + 0.2309699292 * sCube,
      green: -1.2684380046 * lCube + 2.6097574011 * mCube - 0.3413193965 * sCube,
      blue: -0.0041960863 * lCube - 0.7034186147 * mCube + 1.707614701 * sCube,
    };
  }

  function isInSrgbGamut(linearRgb) {
    const epsilon = OKLCH_CONFIG.gamutEpsilon;
    return (
      linearRgb.red >= -epsilon &&
      linearRgb.red <= 1 + epsilon &&
      linearRgb.green >= -epsilon &&
      linearRgb.green <= 1 + epsilon &&
      linearRgb.blue >= -epsilon &&
      linearRgb.blue <= 1 + epsilon
    );
  }

  /**
   * Converts a "#RRGGBB" HEX color into perceptual OKLCH coordinates.
   * @param {string} hex - HEX color string.
   * @returns {OklchColor} Perceptual OKLCH color { l, c, h }.
   */
  function hexToOklch(hex) {
    const normalized = normalizeHex(hex);
    const linearRed = srgbToLinear(parseInt(normalized.slice(1, 3), 16) / 255);
    const linearGreen = srgbToLinear(parseInt(normalized.slice(3, 5), 16) / 255);
    const linearBlue = srgbToLinear(parseInt(normalized.slice(5, 7), 16) / 255);

    const lCone = Math.cbrt(0.4122214708 * linearRed + 0.5363325363 * linearGreen + 0.0514459929 * linearBlue);
    const mCone = Math.cbrt(0.2119034982 * linearRed + 0.6806995451 * linearGreen + 0.1073969566 * linearBlue);
    const sCone = Math.cbrt(0.0883024619 * linearRed + 0.2817188376 * linearGreen + 0.6299787005 * linearBlue);

    const lightness = 0.2104542553 * lCone + 0.793617785 * mCone - 0.0040720468 * sCone;
    const labA = 1.9779984951 * lCone - 2.428592205 * mCone + 0.4505937099 * sCone;
    const labB = 0.0259040371 * lCone + 0.7827717662 * mCone - 0.808675766 * sCone;
    const chroma = Math.sqrt(labA * labA + labB * labB);
    const hue = chroma < 1e-7 ? 0 : (((Math.atan2(labB, labA) * 180) / Math.PI) + 360) % 360;
    return { l: lightness, c: chroma, h: hue };
  }

  /**
   * Converts OKLCH coordinates into an uppercase "#RRGGBB" HEX color, binary-searching
   * chroma C when out of sRGB gamut while preserving L and h.
   * @param {number} l - Perceptual lightness [0, 1].
   * @param {number} c - Chroma (>= 0).
   * @param {number} h - Hue angle in degrees.
   * @returns {string} Uppercase "#RRGGBB" HEX string.
   */
  function oklchToHex(l, c, h) {
    const clampedL = clampValue(l, 0, 1);
    const clampedC = Math.max(0, c);
    const normalizedH = ((h % 360) + 360) % 360;
    if (clampedL <= 0) return "#000000";
    if (clampedL >= 1) return "#FFFFFF";

    let linearRgb = oklchToLinearRgb(clampedL, clampedC, normalizedH);
    if (!isInSrgbGamut(linearRgb)) {
      let lowChroma = 0;
      let highChroma = clampedC;
      for (let iteration = 0; iteration < OKLCH_CONFIG.gamutSearchIterations; iteration += 1) {
        const midChroma = (lowChroma + highChroma) / 2;
        if (isInSrgbGamut(oklchToLinearRgb(clampedL, midChroma, normalizedH))) {
          lowChroma = midChroma;
        } else {
          highChroma = midChroma;
        }
      }
      linearRgb = oklchToLinearRgb(clampedL, lowChroma, normalizedH);
    }

    const toByteHex = (linearChannel) =>
      Math.round(clampValue(linearToSrgb(linearChannel), 0, 1) * 255)
        .toString(16)
        .padStart(2, "0");
    return `#${toByteHex(linearRgb.red)}${toByteHex(linearRgb.green)}${toByteHex(linearRgb.blue)}`.toUpperCase();
  }

  /**
   * Adjusts an accent color along OKLCH L (preserving hue h or C=0 when achromatic)
   * so contrast is >= 3.0:1 against both bgHex and surfaceHex and >= 4.5:1 against accentText.
   * @param {string} seedHex - Candidate seed color (#RRGGBB).
   * @param {string} bgHex - Page background color (#RRGGBB).
   * @param {string} surfaceHex - Card surface color (#RRGGBB).
   * @param {"dark" | "light"} mode - Active theme mode.
   * @param {(firstHex: string, secondHex: string) => number} getContrastRatioFn - WCAG contrast ratio function.
   * @param {(backgroundHex: string) => string} getContrastTextFn - WCAG accentText selector function.
   * @returns {string} Valid uppercase "#RRGGBB" accent color.
   */
  function adjustAccentForSurfaceContrast(
    seedHex,
    bgHex,
    surfaceHex,
    mode,
    getContrastRatioFn,
    getContrastTextFn
  ) {
    const normalizedSeed = normalizeHex(seedHex);
    const passesAllThresholds = (candidateHex) => {
      const accentTextHex = getContrastTextFn(candidateHex);
      return (
        getContrastRatioFn(candidateHex, bgHex) >= OKLCH_CONFIG.minSurfaceContrast &&
        getContrastRatioFn(candidateHex, surfaceHex) >= OKLCH_CONFIG.minSurfaceContrast &&
        getContrastRatioFn(candidateHex, accentTextHex) >= OKLCH_CONFIG.minAccentTextContrast
      );
    };
    if (passesAllThresholds(normalizedSeed)) return normalizedSeed;

    const seedOklch = hexToOklch(normalizedSeed);
    const isAchromatic = seedOklch.c < OKLCH_CONFIG.achromaticChromaThreshold;
    const targetChroma = isAchromatic ? 0 : seedOklch.c;
    const targetHue = isAchromatic ? 0 : seedOklch.h;
    const primaryDirection = mode === "light" ? -1 : 1;

    const searchAlongDirection = (direction) => {
      const totalSteps = Math.ceil(
        (OKLCH_CONFIG.maxSearchLightness - OKLCH_CONFIG.minSearchLightness) /
          OKLCH_CONFIG.searchStep
      );
      for (let stepIndex = 1; stepIndex <= totalSteps; stepIndex += 1) {
        const candidateL = seedOklch.l + direction * stepIndex * OKLCH_CONFIG.searchStep;
        if (candidateL < OKLCH_CONFIG.minSearchLightness || candidateL > OKLCH_CONFIG.maxSearchLightness) {
          break;
        }
        const candidateHex = oklchToHex(candidateL, targetChroma, targetHue);
        if (passesAllThresholds(candidateHex)) return candidateHex;
      }
      return null;
    };

    return (
      searchAlongDirection(primaryDirection) ||
      searchAlongDirection(-primaryDirection) ||
      (mode === "light" ? "#1E293B" : "#E2E8F0")
    );
  }

  /**
   * Generates the 8 UI tokens for "Paper & Ink (paper)" using OKLCH neutral ramps
   * and >= 3.0:1 accent-vs-surface contrast preservation.
   * @param {string} seedHex - Seed color (#RRGGBB).
   * @param {"dark" | "light"} mode - Theme mode ("dark" or "light").
   * @param {(firstHex: string, secondHex: string) => number} getContrastRatioFn - WCAG contrast ratio function.
   * @param {(backgroundHex: string) => string} getContrastTextFn - WCAG accentText selector function.
   * @returns {PaletteTokens} Generated 8-key UI token map.
   */
  function generatePaperTokens(seedHex, mode, getContrastRatioFn, getContrastTextFn) {
    const normalizedMode = mode === "light" ? "light" : "dark";
    const ramp = OKLCH_CONFIG.paperRamps[normalizedMode];
    const bgHex = oklchToHex(ramp.bg, ramp.chroma, ramp.hue);
    const surfaceHex = oklchToHex(ramp.surface, ramp.chroma, ramp.hue);
    const accentHex = adjustAccentForSurfaceContrast(
      seedHex,
      bgHex,
      surfaceHex,
      normalizedMode,
      getContrastRatioFn,
      getContrastTextFn
    );
    return {
      bg: bgHex,
      surface: surfaceHex,
      surfaceHover: oklchToHex(ramp.surfaceHover, ramp.chroma, ramp.hue),
      border: oklchToHex(ramp.border, ramp.chroma, ramp.hue),
      text: oklchToHex(ramp.text, ramp.chroma, ramp.hue),
      textMuted: oklchToHex(ramp.textMuted, ramp.chroma, ramp.hue),
      accent: accentHex,
      accentText: getContrastTextFn(accentHex),
    };
  }

  const oklchApi = Object.freeze({
    OKLCH_CONFIG,
    hexToOklch,
    oklchToHex,
    adjustAccentForSurfaceContrast,
    generatePaperTokens,
  });

  if (globalScope) globalScope.PoppoPaletteOklch = oklchApi;
  if (typeof module !== "undefined" && module.exports) module.exports = oklchApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
