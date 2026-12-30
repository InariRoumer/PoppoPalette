/**
 * @file palette-adventure.js
 * @layer LAYER 2 (Adventure Pure Logic)
 * @responsibility Deterministic OKLCH adventure plans (adv_complement, adv_invert, adv_bold, adv_surprise_a*_b*_c*), hue-collision guard, weighted surprise picker, and 1-line Japanese explanation notes.
 * @inputs Seed color (#RRGGBB), mode ("dark" | "light"), adventure variant key, optional randomFn, and injected WCAG contrast helpers.
 * @outputs Adventure metadata, PaletteTokens, valid surprise keys, and 1-line notes via globalThis.PoppoPaletteAdventure and CommonJS module.exports.
 * @dependencies ./palette-oklch.js (Layer 2 OKLCH pure module; zero browser, DOM, or storage dependencies).
 */

// === [LAYER 2: ADVENTURE PURE LOGIC] ===

(function initializePoppoPaletteAdventure(globalScope) {
  const oklch =
    typeof require === "function" && typeof module !== "undefined" && module.exports
      ? require("./palette-oklch.js")
      : globalScope.PoppoPaletteOklch;

  const SURPRISE_KEY_PATTERN =
    /^adv_surprise_a(60|100|140|180|220|260|300)_b(0|90|180|270)_c(04|08|12)$/;

  /** Tuning constants for adventure plans, vivid search, achromatic guards, and collision rules. */
  const ADVENTURE_CONFIG = Object.freeze({
    defaultSurpriseVariant: "adv_surprise_a100_b180_c04",
    achromaticChromaThreshold: 0.02,
    minHueSeparationDegrees: 60,
    minTextContrast: 7.0,
    minMutedContrast: 4.5,
    /** Fixed partner hues for neutral seeds to prevent floating-point hue jitter. */
    achromaticPartnerHues: Object.freeze({ adv_complement: 258, adv_invert: 160, adv_bold: 35, surpriseBase: 258 }),
    /** OKLCH L sweep ranges for peak in-gamut chroma per hue. */
    vividRange: Object.freeze({
      dark: Object.freeze({ minL: 0.64, maxL: 0.86, stepL: 0.02 }),
      light: Object.freeze({ minL: 0.55, maxL: 0.8, stepL: 0.02 }),
      probeChroma: 0.37,
    }),
    surpriseAccents: Object.freeze([60, 100, 140, 180, 220, 260, 300]),
    surpriseBgShifts: Object.freeze([0, 90, 180, 270]),
    surpriseChromaMap: Object.freeze({ "04": 0.04, "08": 0.08, "12": 0.12 }),
    surpriseNeutralBgWeight: 2,
    surpriseLightChromaScale: 0.6,
  });

  const ADVENTURE_STATIC_VARIANTS = Object.freeze([
    Object.freeze({ key: "adv_complement", label: "補色パキッ", title: "補色パキッ", description: "基準色系の背景に補色ボタンを際立たせる構成", isAdventure: true }),
    Object.freeze({ key: "adv_invert", label: "反転の相棒", title: "反転の相棒", description: "背景を補色に反転し基準色を主役ボタンにする構成", isAdventure: true }),
    Object.freeze({ key: "adv_bold", label: "色面ドン", title: "色面ドン", description: "基準色で背景を染め反対寄りの差し色を置く構成", isAdventure: true }),
  ]);

  const normalizeDegrees = (angle) => ((angle % 360) + 360) % 360;

  /**
   * Computes shortest angular separation [0, 180] between two hue angles.
   * @param {number} firstDegrees - First hue angle.
   * @param {number} secondDegrees - Second hue angle.
   * @returns {number} Shortest separation in degrees.
   */
  function getShortestHueDistance(firstDegrees, secondDegrees) {
    const rawDelta = Math.abs(normalizeDegrees(firstDegrees) - normalizeDegrees(secondDegrees));
    return Math.min(rawDelta, 360 - rawDelta);
  }

  /**
   * Checks whether a key matches the deterministic surprise regex.
   * @param {unknown} rawVariant - Candidate variant key.
   * @returns {boolean} True when valid adv_surprise_* key.
   */
  function isSurpriseVariant(rawVariant) {
    return typeof rawVariant === "string" && SURPRISE_KEY_PATTERN.test(rawVariant);
  }

  /**
   * Checks whether a key is any supported adventure variant (static 3 or surprise).
   * @param {unknown} rawVariant - Candidate variant key.
   * @returns {boolean} True when adventure variant.
   */
  function isAdventureVariant(rawVariant) {
    return (
      typeof rawVariant === "string" &&
      (ADVENTURE_STATIC_VARIANTS.some((entry) => entry.key === rawVariant) ||
        SURPRISE_KEY_PATTERN.test(rawVariant))
    );
  }

  /**
   * Returns metadata for an adventure variant key.
   * @param {string} variantKey - Adventure variant key.
   * @returns {{ key: string, label: string, title: string, description: string, isAdventure: boolean }} Variant metadata.
   */
  function getAdventureVariantDefinition(variantKey) {
    const staticMatch = ADVENTURE_STATIC_VARIANTS.find((entry) => entry.key === variantKey);
    if (staticMatch) return staticMatch;
    return Object.freeze({
      key: isSurpriseVariant(variantKey) ? variantKey : ADVENTURE_CONFIG.defaultSurpriseVariant,
      label: "おまかせ",
      title: "おまかせ",
      description: "衝突ガード付きで背景と差し色を組み合わせる決定論プラン",
      isAdventure: true,
    });
  }

  /**
   * Checks whether a surprise (a, b) pair passes both collision guard rules.
   * @param {number} accentShift - Accent hue shift a.
   * @param {number} bgShift - Background hue shift b.
   * @returns {boolean} True when collision-free.
   */
  function isValidSurprisePair(accentShift, bgShift) {
    if (bgShift === 0 && (accentShift === 140 || accentShift === 180)) return false;
    return getShortestHueDistance(accentShift, bgShift) >= ADVENTURE_CONFIG.minHueSeparationDegrees;
  }

  /**
   * Parses a surprise key and enforces collision guards deterministically.
   * @param {string} variantKey - Surprise variant key.
   * @returns {{ accentShift: number, bgShift: number, bgChromaDark: number }} Safe parameters.
   */
  function parseSurpriseVariant(variantKey) {
    const match = typeof variantKey === "string" ? SURPRISE_KEY_PATTERN.exec(variantKey) : null;
    if (!match) return parseSurpriseVariant(ADVENTURE_CONFIG.defaultSurpriseVariant);
    let accentShift = Number(match[1]);
    const bgShift = Number(match[2]);
    const bgChromaDark = ADVENTURE_CONFIG.surpriseChromaMap[match[3]] || 0.04;
    if (bgShift === 0 && (accentShift === 140 || accentShift === 180)) accentShift = 300;
    if (getShortestHueDistance(accentShift, bgShift) < ADVENTURE_CONFIG.minHueSeparationDegrees) {
      accentShift = normalizeDegrees(bgShift + 120);
    }
    return { accentShift, bgShift, bgChromaDark };
  }

  /**
   * Returns all collision-free deterministic surprise keys with sampling weights.
   * @returns {Array<{ key: string, weight: number }>} Weighted valid surprise pool.
   */
  function getValidSurpriseVariants() {
    const pool = [];
    const chromaCodes = Object.keys(ADVENTURE_CONFIG.surpriseChromaMap);
    for (const bgShift of ADVENTURE_CONFIG.surpriseBgShifts) {
      for (const accentShift of ADVENTURE_CONFIG.surpriseAccents) {
        if (!isValidSurprisePair(accentShift, bgShift)) continue;
        const weight = bgShift === 0 ? ADVENTURE_CONFIG.surpriseNeutralBgWeight : 1;
        for (const code of chromaCodes) {
          pool.push({ key: `adv_surprise_a${accentShift}_b${bgShift}_c${code}`, weight });
        }
      }
    }
    return pool;
  }

  /**
   * Picks a valid surprise key distinct from prevVariant with 2x weight on b=0.
   * @param {string} [prevVariant] - Previously selected surprise key.
   * @param {() => number} [randomFn=Math.random] - Injectable PRNG in [0, 1).
   * @returns {string} Next deterministic adv_surprise_* key.
   */
  function pickRandomSurpriseVariant(prevVariant, randomFn) {
    const rng = typeof randomFn === "function" ? randomFn : Math.random;
    const allEntries = getValidSurpriseVariants();
    const filtered = allEntries.filter((entry) => entry.key !== prevVariant);
    const activePool = filtered.length > 0 ? filtered : allEntries;
    const totalWeight = activePool.reduce((sum, entry) => sum + entry.weight, 0);
    let threshold = Math.max(0, Math.min(0.999999, rng())) * totalWeight;
    for (const entry of activePool) {
      threshold -= entry.weight;
      if (threshold < 0) return entry.key;
    }
    return activePool[activePool.length - 1].key;
  }

  function findVividHexForHue(hueDegrees, mode) {
    const range = ADVENTURE_CONFIG.vividRange[mode];
    let bestHex = oklch.oklchToHex(range.minL, ADVENTURE_CONFIG.vividRange.probeChroma, hueDegrees);
    let bestChroma = -1;
    for (let candidateL = range.minL; candidateL <= range.maxL + 1e-9; candidateL += range.stepL) {
      const candidateHex = oklch.oklchToHex(candidateL, ADVENTURE_CONFIG.vividRange.probeChroma, hueDegrees);
      const actualChroma = oklch.hexToOklch(candidateHex).c;
      if (actualChroma > bestChroma) {
        bestChroma = actualChroma;
        bestHex = candidateHex;
      }
    }
    return bestHex;
  }

  function ensureTextContrast(startL, chroma, hue, bgHex, surfaceHex, mode, minRatio, getContrastRatioFn) {
    const direction = mode === "dark" ? 1 : -1;
    let candidateL = startL;
    let candidateC = chroma;
    let candidateHex = oklch.oklchToHex(candidateL, candidateC, hue);
    for (let step = 0; step < 80; step += 1) {
      if (getContrastRatioFn(candidateHex, bgHex) >= minRatio && getContrastRatioFn(candidateHex, surfaceHex) >= minRatio) {
        return candidateHex;
      }
      candidateL = Math.min(1, Math.max(0, candidateL + direction * 0.015));
      candidateC = Math.max(0, candidateC * 0.92);
      candidateHex = oklch.oklchToHex(candidateL, candidateC, hue);
    }
    return mode === "dark" ? "#FFFFFF" : "#000000";
  }

  /**
   * Generates the 8 UI tokens for any adventure variant while guaranteeing
   * text >= 7.0, textMuted >= 4.5, accentText >= 4.5, and accent vs bg/surface >= 3.0.
   * @param {string} seedHex - Seed color (#RRGGBB).
   * @param {"dark" | "light"} mode - Theme mode ("dark" or "light").
   * @param {string} variantKey - Adventure variant key.
   * @param {(firstHex: string, secondHex: string) => number} getContrastRatioFn - WCAG contrast ratio function.
   * @param {(backgroundHex: string) => string} getContrastTextFn - WCAG accentText selector.
   * @returns {PaletteTokens} Generated 8-key UI token map.
   */
  function generateAdventureTokens(seedHex, mode, variantKey, getContrastRatioFn, getContrastTextFn) {
    const normalizedMode = mode === "light" ? "light" : "dark";
    const isDark = normalizedMode === "dark";
    const seedOklch = oklch.hexToOklch(seedHex);
    const isAchromatic = seedOklch.c < ADVENTURE_CONFIG.achromaticChromaThreshold;

    let bgL = isDark ? 0.18 : 0.95;
    let bgC = isDark ? 0.015 : 0.008;
    let bgH = seedOklch.h;
    let rawAccentHex = seedHex;

    if (variantKey === "adv_complement") {
      bgC = isAchromatic ? 0 : isDark ? 0.015 : 0.008;
      bgH = isAchromatic ? 0 : seedOklch.h;
      const accentHue = isAchromatic ? ADVENTURE_CONFIG.achromaticPartnerHues.adv_complement : normalizeDegrees(seedOklch.h + 180);
      rawAccentHex = findVividHexForHue(accentHue, normalizedMode);
    } else if (variantKey === "adv_invert") {
      bgL = isDark ? 0.22 : 0.94;
      bgC = isAchromatic ? 0.008 : isDark ? 0.065 : 0.045;
      bgH = isAchromatic ? ADVENTURE_CONFIG.achromaticPartnerHues.adv_invert : normalizeDegrees(seedOklch.h + 180);
      rawAccentHex = isAchromatic ? findVividHexForHue(ADVENTURE_CONFIG.achromaticPartnerHues.adv_invert, normalizedMode) : seedHex;
    } else if (variantKey === "adv_bold") {
      const baseHue = isAchromatic ? ADVENTURE_CONFIG.achromaticPartnerHues.adv_bold : seedOklch.h;
      bgL = isDark ? 0.27 : 0.9;
      bgC = isDark ? 0.13 : 0.07;
      bgH = baseHue;
      rawAccentHex = findVividHexForHue(normalizeDegrees(baseHue + 160), normalizedMode);
    } else {
      const parsed = parseSurpriseVariant(variantKey);
      const baseHue = isAchromatic ? ADVENTURE_CONFIG.achromaticPartnerHues.surpriseBase : seedOklch.h;
      bgL = isDark ? 0.22 : 0.93;
      bgC = isDark ? parsed.bgChromaDark : parsed.bgChromaDark * ADVENTURE_CONFIG.surpriseLightChromaScale;
      bgH = normalizeDegrees(baseHue + parsed.bgShift);
      rawAccentHex = findVividHexForHue(normalizeDegrees(baseHue + parsed.accentShift), normalizedMode);
    }

    const bgHex = oklch.oklchToHex(bgL, bgC, bgH);
    const surfaceHex = oklch.oklchToHex(isDark ? Math.min(bgL + 0.045, 0.34) : Math.min(bgL + 0.045, 0.992), isDark ? bgC * 0.92 : bgC * 0.35, bgH);
    const surfaceHoverHex = oklch.oklchToHex(isDark ? Math.min(bgL + 0.09, 0.4) : Math.max(bgL - 0.045, 0.82), isDark ? bgC * 0.88 : Math.min(bgC * 1.1, 0.1), bgH);
    const borderHex = oklch.oklchToHex(isDark ? Math.min(bgL + 0.18, 0.5) : Math.max(bgL - 0.16, 0.68), isDark ? bgC * 0.7 : Math.min(bgC * 0.9, 0.08), bgH);

    const textHex = ensureTextContrast(isDark ? 0.97 : 0.16, Math.min(bgC * 0.18, 0.014), bgH, bgHex, surfaceHex, normalizedMode, ADVENTURE_CONFIG.minTextContrast, getContrastRatioFn);
    const textMutedHex = ensureTextContrast(isDark ? 0.76 : 0.43, Math.min(bgC * 0.25, 0.018), bgH, bgHex, surfaceHex, normalizedMode, ADVENTURE_CONFIG.minMutedContrast, getContrastRatioFn);
    const accentHex = oklch.adjustAccentForSurfaceContrast(rawAccentHex, bgHex, surfaceHex, normalizedMode, getContrastRatioFn, getContrastTextFn);

    return { bg: bgHex, surface: surfaceHex, surfaceHover: surfaceHoverHex, border: borderHex, text: textHex, textMuted: textMutedHex, accent: accentHex, accentText: getContrastTextFn(accentHex) };
  }

  /**
   * Returns a concise 1-line Japanese explanation of what the adventure plan changed.
   * @param {string} variantKey - Active adventure variant key.
   * @param {string} seedHex - Active seed color (#RRGGBB).
   * @returns {string} 1-line Japanese note (empty string for non-adventure keys).
   */
  function getAdventureNote(variantKey, seedHex) {
    if (!isAdventureVariant(variantKey)) return "";
    const isAchromatic = oklch.hexToOklch(seedHex).c < ADVENTURE_CONFIG.achromaticChromaThreshold;
    if (variantKey === "adv_complement") {
      return isAchromatic ? "無彩色のためおすすめの差し色（コバルト）をボタンに提案しました" : "基準色の補色（+180°）をボタンに採用しました";
    }
    if (variantKey === "adv_invert") {
      return isAchromatic ? "無彩色のためニュートラルな背景におすすめの差し色（エメラルド）を提案しました" : "背景に基準色の補色（+180°）を敷き、基準色をボタンへ反転しました";
    }
    if (variantKey === "adv_bold") {
      return isAchromatic ? "無彩色のためおすすめの差し色（テラコッタ色面＋反対色ボタン）を提案しました" : "基準色で背景を大胆に染め、反対寄りの色相（+160°）をボタンに置きました";
    }
    const parsed = parseSurpriseVariant(variantKey);
    if (isAchromatic) return `無彩色のためおすすめの差し色ベースで色相 +${parsed.accentShift}° のボタンを提案しました（おまかせ）`;
    return parsed.bgShift === 0
      ? `基準色系の背景に色相 +${parsed.accentShift}° のボタンを組み合わせました（おまかせ）`
      : `背景を色相 +${parsed.bgShift}° へ振り、ボタンに色相 +${parsed.accentShift}° を組み合わせました（おまかせ）`;
  }

  const adventureApi = Object.freeze({
    ADVENTURE_CONFIG, ADVENTURE_STATIC_VARIANTS, SURPRISE_KEY_PATTERN,
    DEFAULT_SURPRISE_VARIANT: ADVENTURE_CONFIG.defaultSurpriseVariant,
    getShortestHueDistance, isSurpriseVariant, isAdventureVariant, getAdventureVariantDefinition,
    isValidSurprisePair, parseSurpriseVariant, getValidSurpriseVariants, pickRandomSurpriseVariant,
    generateAdventureTokens, getAdventureNote,
  });

  if (globalScope) globalScope.PoppoPaletteAdventure = adventureApi;
  if (typeof module !== "undefined" && module.exports) module.exports = adventureApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
