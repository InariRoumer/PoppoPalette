# PoppoPalette Architecture (v1.2 / Schema v1.0)

> **For AI Agents**: Read this 1-page blueprint first before modifying code or porting modules to **HatoSta (Tauri / TypeScript)**. PoppoPalette is a zero-dependency Vanilla HTML/CSS/JS PWA with strict unidirectional layering.

---

## 1. File Responsibilities

- `palette-core.js` — **Layer 1 (Config & Constants)** + **Layer 2 (Pure Logic)**. Zero `document` / `window` / `localStorage` references. Works in browsers (classic `<script>`), `file://`, GitHub Pages, and Node.js (`module.exports`).
- `palette-storage.js` — **Layer 3 (Formatters & Storage)**. DOM-free CSS/AI/JSON serializers and `localStorage` history adapter exposed via `globalThis.PoppoPaletteStorage` and CommonJS `module.exports`. Depends only on `./palette-core.js`.
- `index.html` — PWA HTML shell and **Layer 4 (UI & Events)** (5-variant comparison panel, static live UI preview with AA contrast warning, per-token color editor & reset controls). Loads `./styles.css`, `./palette-core.js`, and `./palette-storage.js`; contains no color math or storage logic.
- `styles.css` — **Layer 4 (Styles)**. Externalized Vanilla CSS defining responsive 2-column/1-column layouts, component visuals, and dynamic `--app-*` token consumption.
- `manifest.json` — PWA Web App Manifest (`standalone`, relative `./` paths for GitHub Pages subpath hosting).
- `sw.js` — Offline-first Service Worker with versioned cache (`CACHE_NAME = "poppopalette-v1.2.2"`). Pre-caches all local static assets (including `./styles.css` and `./palette-storage.js`) and deletes outdated caches on `activate`.
- `icon.svg` — Scalable vector icon (pigeon + color palette motif) supporting `any` and `maskable` icon sizes.
- `ARCHITECTURE.md` — This design map.

---

## 2. Four-Layer Architecture & Dependency Rules

Dependencies flow strictly **downward only** (`index.html [Layer 4] → palette-storage.js [Layer 3] → palette-core.js [Layer 2 → Layer 1]`):

1. **`// === [LAYER 1: CONFIG & CONSTANTS] ===`** (`palette-core.js`)
   - `PALETTE_VARIANTS` — Fixed-order array of the 5 taste variants (`standard`, `vivid`, `muted`, `soft`, `mono`) with per-mode saturation/lightness envelopes.
   - `PALETTE_CONFIG` — Single source of truth (schema version, default seed/mode/variant, storage key, max history items, WCAG 2.1 luminance & contrast safeguard constants, base Dark/Light neutral curves, ordered token metadata, quick presets).
2. **`// === [LAYER 2: PURE LOGIC] ===`** (`palette-core.js`)
   - Pure, side-effect-free color math, 5-variant generator, immutable per-token override engine (`applyTokenOverrides`), WCAG 2.1 contrast helpers (`getContrastRatio`, `getContrastText`), and record builders with full JSDoc contracts.
   - Strictly **0 references** to `document`, `window`, or `localStorage`.
3. **`// === [LAYER 3: FORMATTERS & STORAGE] ===`** (`palette-storage.js`)
   - Pure serializers (`formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`) and `localStorage` persistence wrapper (`normalizeStoredPaletteRecord`, `loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`).
   - Strictly **0 references** to `document`. Deduplicates consecutive saves by the 4-tuple `(seedHex, mode, variant, canonical overrides)` via `isSamePaletteKey`, appends `" (Custom)"` when customized, and normalizes legacy records missing `variant` or `overrides` to `"standard"` and `{}`.
4. **`// === [LAYER 4: UI & EVENTS] ===`** (`index.html` + `styles.css`)
   - Holds runtime `applicationState` (`seedHex`, `mode`, `variant`, `overrides`, `variants`, `currentPalette`, `history`), renders the 5-variant comparison cards, static live UI preview with `< 4.5:1` (`AA未満`) warning, separated per-token color picker / copy / reset controls, and history list, handles clipboard copy with fallback, and registers `sw.js`.

---

## 3. Data Flow

```text
User Input (Color Picker / #RRGGBB / Preset / Dark-Light / Variant Card / Per-Token Color Picker / Reset)
  │
  ▼ [Layer 4: UI & Events]
normalizeHexColor(rawHex) + normalizePaletteMode(rawMode) + normalizePaletteVariant(rawVariant)
  │
  ▼ [Layer 2: Pure Logic]
generatePaletteVariants(seedHex, mode)
  └─► selected base PaletteRecord
        │
        ▼ applyTokenOverrides(basePalette, overrides)
        ├─► Validates 8 token keys + uppercase #RRGGBB (drops unknown/invalid/unchanged)
        ├─► Auto-recalculates accentText via getContrastText(accent) when accent overridden alone
        └─► Effective PaletteRecord { version, id, name, seedHex, mode, variant, overrides, tokens, createdAt }
  │
  ├──► [Layer 4: index.html] applyThemeVariables() / renderVariantGrid() / renderLivePreview() [AA warning] / renderTokenGrid()
  ├──► [Layer 3: palette-storage.js] formatCssVariables() / formatAiPrompt() [customized="true" if overrides] / formatPaletteJson()
  └──► [Layer 3: palette-storage.js] appendPaletteToHistory() [skips consecutive duplicate (seedHex, mode, variant, overrides)]
```

---

## 4. Fixed Data Schema (`v1.0`)

Preserve exact key names and casing for HatoSta compatibility:

```json
{
  "version": "1.0",
  "id": "pal_YYYYMMDD_HHMMSS_rand",
  "name": "Poppo Dark [Muted] #E11D48 (Custom)",
  "seedHex": "#E11D48",
  "mode": "dark",
  "variant": "muted",
  "overrides": {
    "bg": "#120E10"
  },
  "tokens": {
    "bg": "#120E10",
    "surface": "#271E20",
    "surfaceHover": "#362B2E",
    "border": "#46383B",
    "text": "#F6F3F4",
    "textMuted": "#B0A0A4",
    "accent": "#B54A61",
    "accentText": "#FFFFFF"
  },
  "createdAt": "2026-12-28T20:00:00+09:00"
}
```

- **Variant Keys (Fixed Order)**: `standard` (`標準`), `vivid` (`ビビッド`), `muted` (`くすみ`), `soft` (`やわらか`), `mono` (`モノトーン寄り`). Missing or unknown `variant` falls back to `"standard"`.
- **Overrides Map**: Holds only the changed subset of the 8 token keys (`{}` when unedited). Missing `overrides` in legacy records falls back to `{}`.
- **AI Prompt Format**:
  - Unedited: `<ui_color_palette app="PoppoPalette" schema="1.0" mode="..." variant="..." seed="...">`
  - Customized (`overrides` non-empty): `<ui_color_palette app="PoppoPalette" schema="1.0" mode="..." variant="..." seed="..." customized="true">`
- **WCAG 2.1 Guarantee**: Auto-generated palettes guarantee `text` >= 7:1, `textMuted` >= 4.5:1, and `accentText` >= 4.5:1 across all 5 variants and both modes. After manual overrides, `renderLivePreview` recalculates `getContrastRatio(accentText, accent)` live and flags values below `4.5:1` with `AA未満` without blocking edits.

---

## 5. HatoSta (Tauri / TypeScript) Porting Guide

When porting PoppoPalette into HatoSta, extract the following pieces directly:

- **Direct 1:1 Port (`palette-core.js` → `src/core/palette-core.ts`)**:
  - **Constants**: `PALETTE_VARIANTS`, `PALETTE_CONFIG`
  - **Types (from JSDoc `@typedef`)**: `PaletteMode`, `PaletteVariantKey`, `PaletteVariantDefinition`, `RgbColor`, `HslColor`, `PaletteTokens`, `TokenOverrides`, `PaletteRecord`, `GeneratePaletteOptions`
  - **Pure Functions**: `clampNumber`, `isValidHexColor`, `normalizeHexColor`, `normalizePaletteMode`, `normalizePaletteVariant`, `getPaletteVariantDefinition`, `hexToRgb`, `rgbToHex`, `hexToHsl`, `hslToHex`, `getRelativeLuminance`, `getContrastRatio`, `getContrastText`, `generatePaletteTokens`, `formatIsoLocalTimestamp`, `generatePaletteId`, `buildPaletteName`, `generatePalette`, `generatePaletteVariants`, `sanitizeTokenOverrides`, `hasTokenOverrides`, `serializeCanonicalOverrides`, `applyCustomNameSuffix`, `applyTokenOverrides`, `isSamePaletteSeedAndMode`, `isSamePaletteKey`
- **Portable Serializers (from `palette-storage.js` → `src/core/palette-formatters.ts`)**:
  - `formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`, `isValidPaletteRecord`, `normalizeStoredPaletteRecord`
- **Replace in Tauri (Do NOT port as-is)**:
  - `palette-storage.js` `localStorage` functions (`loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`) → replace with Tauri filesystem / SQLite / store plugin while preserving `HistorySaveResult`, 4-tuple `isSamePaletteKey` deduplication, and legacy `variant` / `overrides` fallback.
  - `index.html` Layer 4 DOM/Event code, `styles.css`, and `sw.js` → replace with HatoSta's frontend framework and native clipboard API.
