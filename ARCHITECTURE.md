# PoppoPalette Architecture (v1.1 / Schema v1.0)

> **For AI Agents**: Read this 1-page blueprint first before modifying code or porting modules to **HatoSta (Tauri / TypeScript)**. PoppoPalette is a zero-dependency Vanilla HTML/CSS/JS PWA with strict unidirectional layering.

---

## 1. File Responsibilities

- `palette-core.js` — **Layer 1 (Config & Constants)** + **Layer 2 (Pure Logic)**. Zero `document` / `window` / `localStorage` references. Works in browsers (classic `<script>`), `file://`, GitHub Pages, and Node.js (`module.exports`).
- `index.html` — Responsive UI markup (5-variant comparison panel, static live UI preview, token grid), Vanilla CSS, **Layer 3 (Formatters & Storage)**, and **Layer 4 (UI & Events)**. Contains no color math.
- `manifest.json` — PWA Web App Manifest (`standalone`, relative `./` paths for GitHub Pages subpath hosting).
- `sw.js` — Offline-first Service Worker with versioned cache (`CACHE_NAME = "poppopalette-v1.1.0"`). Pre-caches all local static assets and deletes outdated caches on `activate`.
- `icon.svg` — Scalable vector icon (pigeon + color palette motif) supporting `any` and `maskable` icon sizes.
- `ARCHITECTURE.md` — This design map.

---

## 2. Four-Layer Architecture & Dependency Rules

Dependencies flow strictly **downward only** (`Layer 4 → Layer 3 → Layer 2 → Layer 1`):

1. **`// === [LAYER 1: CONFIG & CONSTANTS] ===`** (`palette-core.js`)
   - `PALETTE_VARIANTS` — Fixed-order array of the 5 taste variants (`standard`, `vivid`, `muted`, `soft`, `mono`) with per-mode saturation/lightness envelopes.
   - `PALETTE_CONFIG` — Single source of truth (schema version, default seed/mode/variant, storage key, max history items, WCAG 2.1 luminance & contrast safeguard constants, base Dark/Light neutral curves, ordered token metadata, quick presets).
2. **`// === [LAYER 2: PURE LOGIC] ===`** (`palette-core.js`)
   - Pure, side-effect-free color math, 5-variant generator, WCAG 2.1 contrast safeguards, and record builders with full JSDoc contracts.
   - Strictly **0 references** to `document`, `window`, or `localStorage`.
3. **`// === [LAYER 3: FORMATTERS & STORAGE] ===`** (`index.html`)
   - Pure serializers (`formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`) and `localStorage` persistence wrapper (`normalizeStoredPaletteRecord`, `loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`).
   - Deduplicates consecutive saves by `(seedHex, mode, variant)` via `isSamePaletteKey` and normalizes legacy records missing `variant` to `"standard"`.
4. **`// === [LAYER 4: UI & EVENTS] ===`** (`index.html`)
   - Holds runtime `applicationState` (`seedHex`, `mode`, `variant`, `variants`, `currentPalette`, `history`), renders the 5-variant comparison cards, static live UI preview, token cards, and history list, handles clipboard copy with fallback, and registers `sw.js`.

---

## 3. Data Flow

```text
User Input (Color Picker / #RRGGBB Text / Quick Preset / Dark-Light Toggle / Variant Card)
  │
  ▼ [Layer 4: UI & Events]
normalizeHexColor(rawHex) + normalizePaletteMode(rawMode) + normalizePaletteVariant(rawVariant)
  │
  ▼ [Layer 2: Pure Logic]
generatePaletteVariants(seedHex, mode)
  └─► 5x generatePalette(seedHex, mode, variant)
        ├─► hexToHsl(seedHex)
        ├─► generatePaletteTokens(seedHex, mode, variant)  ──► hslToHex() + WCAG 2.1 contrast guards
        └─► PaletteRecord { version, id, name, seedHex, mode, variant, tokens, createdAt }
  │
  ├──► [Layer 4: UI] renderVariantGrid() / applyThemeVariables() / renderLivePreview() / renderTokenGrid()
  ├──► [Layer 3: Formatters] formatCssVariables() / formatAiPrompt() / formatPaletteJson()
  └──► [Layer 3: Storage] appendPaletteToHistory() [skips consecutive duplicate (seedHex, mode, variant)]
```

---

## 4. Fixed Data Schema (`v1.0`)

Preserve exact key names and casing for HatoSta compatibility:

```json
{
  "version": "1.0",
  "id": "pal_YYYYMMDD_HHMMSS_rand",
  "name": "Poppo Dark [Muted] #E11D48",
  "seedHex": "#E11D48",
  "mode": "dark",
  "variant": "muted",
  "tokens": {
    "bg": "#1A1415",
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

- **Variant Keys (Fixed Order)**: `standard` (`標準`), `vivid` (`ビビッド`), `muted` (`くすみ`), `soft` (`やわらか`), `mono` (`モノトーン寄り`). Missing or unknown `variant` values fall back to `"standard"`.
- **AI Prompt Format**: `<ui_color_palette app="PoppoPalette" schema="1.0" mode="..." variant="..." seed="...">` containing the 8 tokens aligned at width `PALETTE_CONFIG.aiPromptAlignmentWidth` (`21`) with `# <description>` comments.
- **WCAG 2.1 Guarantee**: Across all 5 variants and both modes, `text` >= 7:1, `textMuted` >= 4.5:1, and `accentText` >= 4.5:1 (selecting `#FFFFFF` or `#0F172A` by relative luminance).

---

## 5. HatoSta (Tauri / TypeScript) Porting Guide

When porting PoppoPalette into HatoSta, extract the following pieces directly:

- **Direct 1:1 Port (`palette-core.js` → `src/core/palette-core.ts`)**:
  - **Constants**: `PALETTE_VARIANTS`, `PALETTE_CONFIG`
  - **Types (from JSDoc `@typedef`)**: `PaletteMode`, `PaletteVariantKey`, `PaletteVariantDefinition`, `RgbColor`, `HslColor`, `PaletteTokens`, `PaletteRecord`, `GeneratePaletteOptions`
  - **Pure Functions**: `clampNumber`, `isValidHexColor`, `normalizeHexColor`, `normalizePaletteMode`, `normalizePaletteVariant`, `getPaletteVariantDefinition`, `hexToRgb`, `rgbToHex`, `hexToHsl`, `hslToHex`, `getRelativeLuminance`, `getContrastRatio`, `getContrastText`, `generatePaletteTokens`, `formatIsoLocalTimestamp`, `generatePaletteId`, `buildPaletteName`, `generatePalette`, `generatePaletteVariants`, `isSamePaletteSeedAndMode`, `isSamePaletteKey`
- **Portable Serializers (from `index.html` Layer 3 → `src/core/palette-formatters.ts`)**:
  - `formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`, `isValidPaletteRecord`, `normalizeStoredPaletteRecord`
- **Replace in Tauri (Do NOT port as-is)**:
  - Layer 3 `localStorage` functions (`loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`) → replace with Tauri filesystem / SQLite / store plugin while preserving `HistorySaveResult`, `isSamePaletteKey` 3-tuple deduplication, and legacy `variant` fallback.
  - Layer 4 DOM/Event code and `sw.js` → replace with HatoSta's frontend framework and native clipboard API.
