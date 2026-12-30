# PoppoPalette Architecture (v1.3 / Schema v1.0)

> **For AI Agents**: Read this 1-page blueprint first before modifying code or porting modules to **HatoSta (Tauri / TypeScript)**. PoppoPalette is a zero-dependency Vanilla HTML/CSS/JS PWA with strict unidirectional layering.

---

## 1. File Responsibilities

- `palette-oklch.js` — **Layer 2 (OKLCH Pure Logic)**. Perceptual OKLCH ↔ sRGB conversion with gamut chroma clamping, `>= 3.0:1` accent-vs-surface solver, and `"paper"` (`紙とインク`) 8-token generator. Zero `document` / `window` / `localStorage` references; exposed via `globalThis.PoppoPaletteOklch` and CommonJS `module.exports`.
- `palette-core.js` — **Layer 1 (Config & Constants)** + **Layer 2 (Pure Logic)**. 6-taste palette generation (existing 5 HSL tastes + `"paper"` delegated to `./palette-oklch.js`), immutable `applyTokenOverrides`, WCAG 2.1 contrast helpers, and schema v1.0 record builders. Zero `document` / `window` / `localStorage` references.
- `palette-storage.js` — **Layer 3 (Formatters & Storage)**. DOM-free CSS/AI/JSON serializers and `localStorage` history adapter exposed via `globalThis.PoppoPaletteStorage` and CommonJS `module.exports`. Depends only on `./palette-core.js`.
- `index.html` — PWA HTML shell and **Layer 4 (UI & Events)** (6-variant comparison panel, static live UI preview with AA contrast warning, per-token color editor & reset controls). Loads `./styles.css`, `./palette-oklch.js`, `./palette-core.js`, and `./palette-storage.js`.
- `styles.css` — **Layer 4 (Styles)**. Externalized Vanilla CSS defining responsive 2-column/1-column layouts, 3×2 / 2×3 variant grid, and dynamic `--app-*` token styling.
- `manifest.json` — PWA Web App Manifest (`standalone`, relative `./` paths for GitHub Pages subpath hosting).
- `sw.js` — Offline-first Service Worker (`CACHE_NAME = "poppopalette-v1.3.0"`). Pre-caches all local static assets (including `./palette-oklch.js`, `./palette-storage.js`, `./styles.css`) and deletes outdated caches on `activate`.
- `icon.svg` — Scalable vector icon (pigeon + color palette motif) supporting `any` and `maskable` icon sizes.
- `ARCHITECTURE.md` — This design map.

---

## 2. Four-Layer Architecture & Dependency Rules

Dependencies flow strictly **downward only** (`index.html [L4] → palette-storage.js [L3] → palette-core.js [L1/L2] → palette-oklch.js [L2]`):

1. **`// === [LAYER 1: CONFIG & CONSTANTS] ===`** (`palette-core.js`)
   - `PALETTE_VARIANTS` — Fixed-order array of the 6 taste variants (`standard`, `vivid`, `muted`, `soft`, `mono`, `paper`).
   - `PALETTE_CONFIG` — Single source of truth (schema version, defaults, storage key, max history items, WCAG 2.1 constants, base Dark/Light curves, ordered 8 token definitions, quick presets).
2. **`// === [LAYER 2: PURE LOGIC] ===`** (`palette-core.js` + `palette-oklch.js`)
   - `palette-core.js`: HSL conversion, 5 HSL taste curves, delegation of `"paper"` to `palette-oklch.js`, immutable `applyTokenOverrides`, WCAG 2.1 `getContrastRatio` / `getContrastText`, and record builders.
   - `palette-oklch.js`: `hexToOklch`, `oklchToHex` (sRGB gamut chroma binary search), `adjustAccentForSurfaceContrast` (`>= 3.0:1` vs bg/surface & `>= 4.5:1` vs `accentText`), and `generatePaperTokens`.
   - Strictly **0 references** to `document`, `window`, or `localStorage`.
3. **`// === [LAYER 3: FORMATTERS & STORAGE] ===`** (`palette-storage.js`)
   - Pure serializers (`formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`) and `localStorage` persistence wrapper (`normalizeStoredPaletteRecord`, `loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`).
   - Strictly **0 references** to `document`. Deduplicates consecutive saves by `(seedHex, mode, variant, canonical overrides)` via `isSamePaletteKey`, appends `" (Custom)"` when customized, and falls back legacy/unknown `variant` or missing `overrides` to `"standard"` and `{}`.
4. **`// === [LAYER 4: UI & EVENTS] ===`** (`index.html` + `styles.css`)
   - Manages `applicationState`, renders 6-variant comparison cards, static live UI preview with `< 4.5:1` (`AA未満`) warning, separated per-token color picker / copy / reset controls, and history list, handles clipboard copy, and registers `sw.js`.

---

## 3. Data Flow

```text
User Input (Color Picker / #RRGGBB / Preset / Dark-Light / 6 Variant Cards / Per-Token Picker / Reset)
  │
  ▼ [Layer 4: index.html]
normalizeHexColor(rawHex) + normalizePaletteMode(rawMode) + normalizePaletteVariant(rawVariant)
  │
  ▼ [Layer 2: palette-core.js -> palette-oklch.js (for "paper")]
generatePaletteVariants(seedHex, mode) -> 6x PaletteRecord (5 HSL + 1 OKLCH "paper")
  └─► selected base PaletteRecord -> applyTokenOverrides(basePalette, overrides)
        └─► Effective PaletteRecord { version, id, name, seedHex, mode, variant, overrides, tokens, createdAt }
  │
  ├──► [Layer 4: index.html] applyThemeVariables() / renderVariantGrid() / renderLivePreview() / renderTokenGrid()
  ├──► [Layer 3: palette-storage.js] formatCssVariables() / formatAiPrompt() / formatPaletteJson()
  └──► [Layer 3: palette-storage.js] appendPaletteToHistory() [4-tuple dedup]
```

---

## 4. Fixed Data Schema (`v1.0`)

Preserve exact key names and casing for HatoSta compatibility:

```json
{
  "version": "1.0",
  "id": "pal_YYYYMMDD_HHMMSS_rand",
  "name": "Poppo Dark [Paper] #2563EB",
  "seedHex": "#2563EB",
  "mode": "dark",
  "variant": "paper",
  "overrides": {},
  "tokens": {
    "bg": "#060606",
    "surface": "#080808",
    "surfaceHover": "#141414",
    "border": "#585858",
    "text": "#F5F5F5",
    "textMuted": "#989898",
    "accent": "#2563EB",
    "accentText": "#FFFFFF"
  },
  "createdAt": "2026-12-28T20:00:00+09:00"
}
```

- **Variant Keys (Fixed Order)**: `standard` (`標準`), `vivid` (`ビビッド`), `muted` (`くすみ`), `soft` (`やわらか`), `mono` (`モノトーン寄り`), `paper` (`紙とインク`). Missing or unknown `variant` falls back to `"standard"`.
- **Overrides Map**: Holds only the changed subset of the 8 token keys (`{}` when unedited). Missing `overrides` in legacy records falls back to `{}`.
- **AI Prompt Format**: `<ui_color_palette app="PoppoPalette" schema="1.0" mode="..." variant="..." seed="...">` (adds `customized="true"` only when `overrides` is non-empty).
- **WCAG 2.1 Guarantee**: All 6 auto-generated tastes guarantee `text >= 7:1`, `textMuted >= 4.5:1`, and `accentText >= 4.5:1`; `"paper"` additionally guarantees `accent >= 3.0:1` against both `bg` and `surface`.

---

## 5. HatoSta (Tauri / TypeScript) Porting Guide

- **Direct 1:1 Port (`palette-oklch.js` → `src/core/palette-oklch.ts`, `palette-core.js` → `src/core/palette-core.ts`)**:
  - **OKLCH Module**: `OKLCH_CONFIG`, `OklchColor`, `hexToOklch`, `oklchToHex`, `adjustAccentForSurfaceContrast`, `generatePaperTokens`
  - **Core Constants & Types**: `PALETTE_VARIANTS`, `PALETTE_CONFIG`, `PaletteMode`, `PaletteVariantKey`, `PaletteVariantDefinition`, `RgbColor`, `HslColor`, `PaletteTokens`, `TokenOverrides`, `PaletteRecord`, `GeneratePaletteOptions`
  - **Core Pure Functions**: `clampNumber`, `isValidHexColor`, `normalizeHexColor`, `normalizePaletteMode`, `normalizePaletteVariant`, `getPaletteVariantDefinition`, `hexToRgb`, `rgbToHex`, `hexToHsl`, `hslToHex`, `getRelativeLuminance`, `getContrastRatio`, `getContrastText`, `generatePaletteTokens`, `formatIsoLocalTimestamp`, `generatePaletteId`, `buildPaletteName`, `generatePalette`, `generatePaletteVariants`, `sanitizeTokenOverrides`, `hasTokenOverrides`, `serializeCanonicalOverrides`, `applyCustomNameSuffix`, `applyTokenOverrides`, `isSamePaletteSeedAndMode`, `isSamePaletteKey`
- **Portable Serializers (`palette-storage.js` → `src/core/palette-formatters.ts`)**:
  - `formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`, `isValidPaletteRecord`, `normalizeStoredPaletteRecord`
- **Replace in Tauri (Do NOT port as-is)**:
  - `palette-storage.js` `localStorage` functions (`loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`) → replace with Tauri filesystem / SQLite / store plugin while preserving `HistorySaveResult`, 4-tuple deduplication, and legacy `variant` / `overrides` fallback.
  - `index.html` Layer 4 DOM/Event code, `styles.css`, and `sw.js` → replace with HatoSta's frontend framework and native clipboard API.
