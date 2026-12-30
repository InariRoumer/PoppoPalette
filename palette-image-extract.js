/**
 * @file palette-image-extract.js
 * @layer LAYER 2 (Image Color Extract Pure Logic)
 * @responsibility Deterministic local image color extraction: aspect-preserving downscale sizing, OKLab farthest-point + k-means dominant color extraction, and 7x7px linear-RGB average eyedropper sampling.
 * @inputs Natural image dimensions, flat RGBA pixel arrays (Uint8ClampedArray or numeric Array), sampling coordinates, and optional extraction parameters.
 * @outputs Scaled dimension objects, uppercase #RRGGBB candidate arrays, and sampled #RRGGBB colors via globalThis.PoppoPaletteImageExtract and CommonJS module.exports.
 * @dependencies None (pure math module; zero browser, DOM, or storage dependencies).
 */

// === [LAYER 2: IMAGE COLOR EXTRACT PURE LOGIC] ===

(function initializePoppoPaletteImageExtract(globalScope) {
  /** Design parameters for scaling, OKLab dominant clustering, deduplication, and linear-RGB sampling. */
  const IMAGE_EXTRACT_CONFIG = Object.freeze({
    defaultMaxEdge: 560, // Caps longest scaled edge to bound pixel cost while keeping detail.
    alphaThreshold: 200, // Ignores transparent and semi-transparent edge pixels (alpha > 200).
    targetSamples: 12000, // Upper bound on sampled pixels for fast deterministic clustering.
    maxClusters: 24, // Farthest-point seed cap to preserve distinct vivid accents.
    minFarthestDistSq: 1e-4, // Stops seeding once remaining pixels match existing seeds.
    kmeansIterations: 8, // Fixed deterministic k-means refinement iterations.
    minClusterShare: 0.004, // Drops noise clusters occupying < 0.4% of opaque pixels.
    chromaBaseWeight: 0.04, // Balances area share against chroma so vivid accents surface.
    darkLightnessThreshold: 0.25, // Downweights dark shadow clusters (L < 0.25).
    darkPenaltyFactor: 0.35, // Score multiplier applied to near-black shadow clusters.
    achromaticChromaThreshold: 0.035, // Neutral threshold for capping gray/white/black candidates.
    maxAchromaticColors: 2, // Allows at most 2 neutral candidates in the result list.
    minOklabDistSq: 0.01, // Deduplicates perceptually close colors in OKLab space.
    minHueDiffDeg: 28, // Deduplicates chromatic candidates within 28 degrees of hue...
    minLightnessDiff: 0.25, // ...when their lightness difference is also under 0.25.
    defaultMaxColors: 5, // Default maximum candidate colors returned.
    defaultSampleRadius: 3, // Radius 3 yields a 7x7px eyedropper averaging patch.
    srgbToLinearThreshold: 0.04045, // IEC 61966-2-1 sRGB -> linear threshold.
    linearToSrgbThreshold: 0.0031308, // IEC 61966-2-1 linear -> sRGB threshold.
    srgbLinearFactor: 12.92,
    srgbOffset: 0.055,
    srgbScale: 1.055,
    srgbGamma: 2.4,
  });

  /** @typedef {{ width: number, height: number }} ScaledDimensions */
  /** @typedef {{ maxColors?: number }} ExtractOptions */

  function clampUnit(value) {
    return !Number.isFinite(value) ? 0 : value < 0 ? 0 : value > 1 ? 1 : value;
  }

  function srgbByteToLinear(byteValue) {
    const channel = clampUnit(byteValue / 255);
    return channel <= IMAGE_EXTRACT_CONFIG.srgbToLinearThreshold
      ? channel / IMAGE_EXTRACT_CONFIG.srgbLinearFactor
      : Math.pow((channel + IMAGE_EXTRACT_CONFIG.srgbOffset) / IMAGE_EXTRACT_CONFIG.srgbScale, IMAGE_EXTRACT_CONFIG.srgbGamma);
  }

  function linearToSrgbByte(linearValue) {
    const clamped = clampUnit(linearValue);
    const srgb =
      clamped <= IMAGE_EXTRACT_CONFIG.linearToSrgbThreshold
        ? IMAGE_EXTRACT_CONFIG.srgbLinearFactor * clamped
        : IMAGE_EXTRACT_CONFIG.srgbScale * Math.pow(clamped, 1 / IMAGE_EXTRACT_CONFIG.srgbGamma) - IMAGE_EXTRACT_CONFIG.srgbOffset;
    return Math.round(clampUnit(srgb) * 255);
  }

  function rgbBytesToHex(red, green, blue) {
    const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase();
    return `#${toHex(red)}${toHex(green)}${toHex(blue)}`;
  }

  function srgbBytesToOklab(red, green, blue) {
    const lr = srgbByteToLinear(red);
    const lg = srgbByteToLinear(green);
    const lb = srgbByteToLinear(blue);
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }

  function oklabToHex(lightness, axisA, axisB) {
    const l = lightness + 0.3963377774 * axisA + 0.2158037573 * axisB;
    const m = lightness - 0.1055613458 * axisA - 0.0638541728 * axisB;
    const s = lightness - 0.0894841775 * axisA - 1.291485548 * axisB;
    const l3 = l * l * l;
    const m3 = m * m * m;
    const s3 = s * s * s;
    return rgbBytesToHex(
      linearToSrgbByte(+4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
      linearToSrgbByte(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
      linearToSrgbByte(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3)
    );
  }

  function isValidRgbaBuffer(rgba, width, height) {
    if (!rgba || typeof rgba.length !== "number" || !Number.isFinite(width) || !Number.isFinite(height)) return false;
    const intW = Math.floor(width);
    const intH = Math.floor(height);
    return intW > 0 && intH > 0 && rgba.length >= intW * intH * 4;
  }

  /**
   * Computes aspect-preserving integer dimensions scaled so the longest edge
   * does not exceed maxEdge. Returns { width: 0, height: 0 } for invalid input.
   *
   * @param {number} naturalWidth
   * @param {number} naturalHeight
   * @param {number} [maxEdge=560]
   * @returns {ScaledDimensions}
   */
  function computeScaledDimensions(naturalWidth, naturalHeight, maxEdge = IMAGE_EXTRACT_CONFIG.defaultMaxEdge) {
    if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight) || naturalWidth <= 0 || naturalHeight <= 0) {
      return { width: 0, height: 0 };
    }
    const limit = Number.isFinite(maxEdge) && maxEdge >= 1 ? Math.floor(maxEdge) : IMAGE_EXTRACT_CONFIG.defaultMaxEdge;
    const longestEdge = Math.max(naturalWidth, naturalHeight);
    if (longestEdge <= limit) {
      return { width: Math.max(1, Math.round(naturalWidth)), height: Math.max(1, Math.round(naturalHeight)) };
    }
    const scale = limit / longestEdge;
    return { width: Math.max(1, Math.round(naturalWidth * scale)), height: Math.max(1, Math.round(naturalHeight * scale)) };
  }

  /**
   * Extracts up to maxColors dominant uppercase #RRGGBB colors from an RGBA
   * pixel buffer using deterministic OKLab farthest-point seeding and k-means.
   *
   * @param {Uint8ClampedArray|number[]} rgba
   * @param {number} width
   * @param {number} height
   * @param {ExtractOptions} [options]
   * @returns {string[]}
   */
  function extractDominantHexColors(rgba, width, height, options) {
    if (!isValidRgbaBuffer(rgba, width, height)) return [];
    const maxColors =
      options && Number.isFinite(options.maxColors) && options.maxColors > 0
        ? Math.floor(options.maxColors)
        : IMAGE_EXTRACT_CONFIG.defaultMaxColors;
    const pixelCount = Math.floor(width) * Math.floor(height);
    const step = Math.max(1, Math.floor((rgba.length / 4) / IMAGE_EXTRACT_CONFIG.targetSamples));
    const samples = [];
    for (let px = 0; px < pixelCount; px += step) {
      const idx = px * 4;
      if (rgba[idx + 3] > IMAGE_EXTRACT_CONFIG.alphaThreshold) {
        samples.push(srgbBytesToOklab(rgba[idx], rgba[idx + 1], rgba[idx + 2]));
      }
    }
    const sampleCount = samples.length;
    if (sampleCount === 0) return [];

    const centers = [samples[0].slice()];
    const minDistSq = new Float64Array(sampleCount).fill(Infinity);
    while (centers.length < IMAGE_EXTRACT_CONFIG.maxClusters) {
      const last = centers[centers.length - 1];
      let farthestIdx = -1;
      let bestDistSq = -1;
      for (let i = 0; i < sampleCount; i += 1) {
        const dL = samples[i][0] - last[0];
        const da = samples[i][1] - last[1];
        const db = samples[i][2] - last[2];
        const d2 = dL * dL + da * da + db * db;
        if (d2 < minDistSq[i]) minDistSq[i] = d2;
        if (minDistSq[i] > bestDistSq) { bestDistSq = minDistSq[i]; farthestIdx = i; }
      }
      if (farthestIdx === -1 || bestDistSq < IMAGE_EXTRACT_CONFIG.minFarthestDistSq) break;
      centers.push(samples[farthestIdx].slice());
    }

    const clusterCount = centers.length;
    const sumL = new Float64Array(clusterCount);
    const sumA = new Float64Array(clusterCount);
    const sumB = new Float64Array(clusterCount);
    const counts = new Int32Array(clusterCount);
    for (let iter = 0; iter < IMAGE_EXTRACT_CONFIG.kmeansIterations; iter += 1) {
      sumL.fill(0); sumA.fill(0); sumB.fill(0); counts.fill(0);
      for (let i = 0; i < sampleCount; i += 1) {
        const s = samples[i];
        let nearestIdx = 0;
        let nearestDistSq = Infinity;
        for (let c = 0; c < clusterCount; c += 1) {
          const dL = s[0] - centers[c][0];
          const da = s[1] - centers[c][1];
          const db = s[2] - centers[c][2];
          const d2 = dL * dL + da * da + db * db;
          if (d2 < nearestDistSq) { nearestDistSq = d2; nearestIdx = c; }
        }
        sumL[nearestIdx] += s[0]; sumA[nearestIdx] += s[1]; sumB[nearestIdx] += s[2]; counts[nearestIdx] += 1;
      }
      for (let c = 0; c < clusterCount; c += 1) {
        if (counts[c] > 0) {
          centers[c][0] = sumL[c] / counts[c];
          centers[c][1] = sumA[c] / counts[c];
          centers[c][2] = sumB[c] / counts[c];
        }
      }
    }

    const candidates = [];
    for (let c = 0; c < clusterCount; c += 1) {
      const share = counts[c] / sampleCount;
      if (share < IMAGE_EXTRACT_CONFIG.minClusterShare) continue;
      const [L, a, b] = centers[c];
      const chroma = Math.hypot(a, b);
      const darkFactor = L < IMAGE_EXTRACT_CONFIG.darkLightnessThreshold ? IMAGE_EXTRACT_CONFIG.darkPenaltyFactor : 1;
      const score = Math.sqrt(share) * (IMAGE_EXTRACT_CONFIG.chromaBaseWeight + chroma) * darkFactor;
      const hueDeg = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
      candidates.push({ L, a, b, share, score, hueDeg, isAchromatic: chroma < IMAGE_EXTRACT_CONFIG.achromaticChromaThreshold });
    }
    candidates.sort((x, y) => y.score - x.score || y.share - x.share || y.L - x.L);

    const selected = [];
    const selectedHexes = [];
    let achromaticUsed = 0;
    for (let i = 0; i < candidates.length && selectedHexes.length < maxColors; i += 1) {
      const cand = candidates[i];
      if (cand.isAchromatic && achromaticUsed >= IMAGE_EXTRACT_CONFIG.maxAchromaticColors) continue;
      const tooClose = selected.some((prev) => {
        const dL = cand.L - prev.L;
        const da = cand.a - prev.a;
        const db = cand.b - prev.b;
        if (dL * dL + da * da + db * db < IMAGE_EXTRACT_CONFIG.minOklabDistSq) return true;
        if (!cand.isAchromatic && !prev.isAchromatic) {
          const rawHue = Math.abs(cand.hueDeg - prev.hueDeg);
          return Math.min(rawHue, 360 - rawHue) < IMAGE_EXTRACT_CONFIG.minHueDiffDeg && Math.abs(dL) < IMAGE_EXTRACT_CONFIG.minLightnessDiff;
        }
        return false;
      });
      if (tooClose) continue;
      const hex = oklabToHex(cand.L, cand.a, cand.b);
      if (selectedHexes.includes(hex)) continue;
      selected.push(cand);
      selectedHexes.push(hex);
      if (cand.isAchromatic) achromaticUsed += 1;
    }
    return selectedHexes;
  }

  /**
   * Computes the linear-RGB average of opaque pixels (alpha > 200) inside a
   * (2 * radius + 1) square around (centerX, centerY), returning uppercase #RRGGBB
   * or null when no opaque pixel exists in the sampled region.
   *
   * @param {Uint8ClampedArray|number[]} rgba
   * @param {number} width
   * @param {number} height
   * @param {number} centerX
   * @param {number} centerY
   * @param {number} [radius=3]
   * @returns {string|null}
   */
  function sampleAverageHex(rgba, width, height, centerX, centerY, radius = IMAGE_EXTRACT_CONFIG.defaultSampleRadius) {
    if (!isValidRgbaBuffer(rgba, width, height) || !Number.isFinite(centerX) || !Number.isFinite(centerY)) return null;
    const intW = Math.floor(width);
    const intH = Math.floor(height);
    const cx = Math.max(0, Math.min(intW - 1, Math.round(centerX)));
    const cy = Math.max(0, Math.min(intH - 1, Math.round(centerY)));
    const r = Number.isFinite(radius) && radius >= 0 ? Math.floor(radius) : IMAGE_EXTRACT_CONFIG.defaultSampleRadius;
    const minX = Math.max(0, cx - r), maxX = Math.min(intW - 1, cx + r);
    const minY = Math.max(0, cy - r), maxY = Math.min(intH - 1, cy + r);
    let sumR = 0, sumG = 0, sumB = 0, validCount = 0;
    for (let y = minY; y <= maxY; y += 1) {
      const rowOffset = y * intW;
      for (let x = minX; x <= maxX; x += 1) {
        const idx = (rowOffset + x) * 4;
        if (rgba[idx + 3] > IMAGE_EXTRACT_CONFIG.alphaThreshold) {
          sumR += srgbByteToLinear(rgba[idx]);
          sumG += srgbByteToLinear(rgba[idx + 1]);
          sumB += srgbByteToLinear(rgba[idx + 2]);
          validCount += 1;
        }
      }
    }
    if (validCount === 0) return null;
    return rgbBytesToHex(linearToSrgbByte(sumR / validCount), linearToSrgbByte(sumG / validCount), linearToSrgbByte(sumB / validCount));
  }

  const imageExtractApi = Object.freeze({ IMAGE_EXTRACT_CONFIG, computeScaledDimensions, extractDominantHexColors, sampleAverageHex });
  if (typeof module !== "undefined" && module.exports) module.exports = imageExtractApi;
  if (globalScope && typeof globalScope === "object") globalScope.PoppoPaletteImageExtract = imageExtractApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
