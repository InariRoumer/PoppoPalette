# PoppoPalette Architecture (v1.0)

> **For AI Agents**: Read this 1-page blueprint first before modifying code or porting modules to **HatoSta (Tauri / TypeScript)**. PoppoPalette is a zero-dependency Vanilla HTML/CSS/JS PWA with strict unidirectional layering.

---

## 1. File Responsibilities

- `palette-core.js` — **Layer 1 (Config & Constants)** + **Layer 2 (Pure Logic)**. Zero `document` / `window` / `localStorage` references. Works in browsers (classic `<script>`), `file://`, GitHub Pages, and Node.js (`module.exports`).
- `index.html` — Responsive UI markup, Vanilla CSS, **Layer 3 (Formatters & Storage)**, and **Layer 4 (UI & Events)**. Contains no color math.
- `manifest.json` — PWA Web App Manifest (`standalone`, relative `./` paths for GitHub Pages subpath hosting).
- `sw.js` — Offline-first Service Worker with versioned cache (`CACHE_VERSION = "poppopalette-v1.0.0"`). Pre-caches all local static assets.
- `icon.svg` — Scalable vector icon (pigeon + color palette motif) supporting `any` and `maskable` icon sizes.
- `ARCHITECTURE.md` — This design map.

---

## 2. Four-Layer Architecture & Dependency Rules

Dependencies flow strictly **downward only** (`Layer 4 → Layer 3 → Layer 2 → Layer 1`):

1. **`// === [LAYER 1: CONFIG & CONSTANTS] ===`** (`palette-core.js`)
   - Single source of truth: `PALETTE_CONFIG` (schema version, storage key, max history items, WCAG luminance constants, Dark/Light HSL derivation curves, ordered token metadata, quick presets).
2. **`// === [LAYER 2: PURE LOGIC] ===`** (`palette-core.js`)
   - Pure, side-effect-free color math and record builders with full JSDoc contracts.
   - Strictly **0 references** to `document`, `window`, or `localStorage`.
3. **`// === [LAYER 3: FORMATTERS & STORAGE] ===`** (`index.html`)
   - Pure serializers (`formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`) and `localStorage` persistence wrapper (`loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`).
   - Supports dependency-injected `storageOverride` for deterministic testing.
4. **`// === [LAYER 4: UI & EVENTS] ===`** (`index.html`)
   - Holds runtime `applicationState`, binds DOM events, applies CSS custom properties (`--app-*`), renders live preview / token cards / history list, handles clipboard copy with fallback, and registers `sw.js`.

---

## 3. Data Flow

```text
User Input (Color Picker / #RRGGBB Text / Quick Preset / Dark-Light Toggle)
  │
  ▼ [Layer 4: UI & Events]
normalizeHexColor(rawHex) + normalizePaletteMode(rawMode)
  │
  ▼ [Layer 2: Pure Logic]
generatePalette(seedHex, mode)
  ├─► hexToHsl(seedHex)
  ├─► generatePaletteTokens(seedHex, mode)  ──► hslToHex() + getContrastText() [WCAG 2.1]
  └─► PaletteRecord { version, id, name, seedHex, mode, tokens, createdAt }
  │
  ├──► [Layer 4: UI] applyThemeVariables() / renderLivePreview() / renderTokenGrid()
  ├──► [Layer 3: Formatters] formatCssVariables() / formatAiPrompt() / formatPaletteJson()
  └──► [Layer 3: Storage] appendPaletteToHistory() [skips consecutive duplicate (seedHex, mode)]
```

---

## 4. Fixed Data Schema (`v1.0`)

Preserve exact key names and casing for HatoSta compatibility:

```json
{
  "version": "1.0",
  "id": "pal_YYYYMMDD_HHMMSS_rand",
  "name": "Poppo Dark #2563EB",
  "seedHex": "#2563EB",
  "mode": "dark",
  "tokens": {
    "bg": "#0F1117",
    "surface": "#181C25",
    "surfaceHover": "#222736",
    "border": "#2C3345",
    "text": "#F1F5F9",
    "textMuted": "#94A3B8",
    "accent": "#3B82F6",
    "accentText": "#FFFFFF"
  },
  "createdAt": "2026-12-28T20:00:00+09:00"
}
```

- **AI Prompt Format**: `<ui_color_palette app="PoppoPalette" schema="1.0" mode="..." seed="...">` containing the 8 tokens aligned at width `PALETTE_CONFIG.aiPromptAlignmentWidth` (`21`) with `# <description>` comments.
- **WCAG Guarantee**: `accentText` is always chosen dynamically between `#FFFFFF` and `#0F172A` by comparing WCAG 2.1 contrast ratios against `accent`.

---

## 5. HatoSta (Tauri / TypeScript) Porting Guide

When porting PoppoPalette into HatoSta, extract the following pieces directly:

- **Direct 1:1 Port (`palette-core.js` → `src/core/palette-core.ts`)**:
  - **Constant**: `PALETTE_CONFIG`
  - **Types (from JSDoc `@typedef`)**: `PaletteMode`, `RgbColor`, `HslColor`, `PaletteTokens`, `PaletteRecord`, `GeneratePaletteOptions`
  - **Pure Functions**: `clampNumber`, `isValidHexColor`, `normalizeHexColor`, `normalizePaletteMode`, `hexToRgb`, `rgbToHex`, `hexToHsl`, `hslToHex`, `getRelativeLuminance`, `getContrastRatio`, `getContrastText`, `generatePaletteTokens`, `formatIsoLocalTimestamp`, `generatePaletteId`, `buildPaletteName`, `generatePalette`, `isSamePaletteSeedAndMode`
- **Portable Serializers (from `index.html` Layer 3 → `src/core/palette-formatters.ts`)**:
  - `formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`, `isValidPaletteRecord`
- **Replace in Tauri (Do NOT port as-is)**:
  - Layer 3 `localStorage` functions (`loadPaletteHistory`, `savePaletteHistory`, `appendPaletteToHistory`, `deletePaletteFromHistory`) → replace with Tauri filesystem / SQLite / store plugin while keeping `HistorySaveResult` and `isSamePaletteSeedAndMode` deduplication semantics.
  - Layer 4 DOM/Event code and `sw.js` → replace with HatoSta's frontend framework and native clipboard API.
