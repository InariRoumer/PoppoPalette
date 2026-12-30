# PoppoPalette Architecture (v1.7 / Schema v1.0)

> **For AI Agents**: Read this 1-page blueprint first before modifying code or porting modules to **HatoSta (Tauri / TypeScript)**. PoppoPalette is a zero-dependency Vanilla HTML/CSS/JS PWA with strict unidirectional layering.

---

## 1. File Responsibilities

- `palette-oklch.js` — **Layer 2 (OKLCH Pure Logic)**. OKLCH ↔ sRGB conversion with gamut chroma clamping, `>= 3.0:1` accent-vs-surface solver, and `"paper"` (`紙とインク`) 8-token generator. Zero DOM/storage refs; exposed via `globalThis.PoppoPaletteOklch` / `module.exports`.
- `palette-adventure.js` — **Layer 2 (Adventure Pure Logic)**. Deterministic OKLCH adventure plans (`adv_complement`, `adv_invert`, `adv_bold`, `adv_surprise_a*_b*_c*`), hue-collision guard, weighted surprise picker, achromatic partner hues, and 1-line Japanese explanation notes. Depends only on `./palette-oklch.js`; exposed via `globalThis.PoppoPaletteAdventure` / `module.exports`.
- `palette-image-extract.js` — **Layer 2 (Image Color Extract Pure Logic)**. Deterministic downscale sizing (`computeScaledDimensions`), OKLab farthest-point + k-means dominant color extraction (`extractDominantHexColors`), and 7×7px linear-RGB eyedropper sampling (`sampleAverageHex`). Zero DOM/canvas/storage refs; exposed via `globalThis.PoppoPaletteImageExtract` / `module.exports`.
- `palette-core.js` — **Layer 1 (Config & Constants)** + **Layer 2 (Pure Logic)**. 6 classic tastes (5 HSL + `"paper"`) plus adventure delegation (`"adv_*"`), immutable `applyTokenOverrides`, WCAG 2.1 helpers, and schema v1.0 record builders. Zero DOM/storage refs.
- `palette-storage.js` — **Layer 3 (Formatters & Storage)**. DOM-free CSS/AI/JSON serializers and `localStorage` history adapter (`globalThis.PoppoPaletteStorage` / `module.exports`). Depends only on `./palette-core.js`.
- `palette-card-export.js` — **Layer 4 (Card Image Export & Share)**. Local 1200×800 PNG specimen card generator (`buildPaletteCardModel`, `renderPaletteCardToCanvas`, `exportPaletteCardImage`) using Canvas 2D API and Web Share API with PNG download fallback (non-persistent; zero external fonts/libs).
- `palette-share-target.js` — **Layer 4 (Web Share Target Receiver)**. Parses `?shared=*` query (`parseShareQuery`, `buildCleanUrlWithoutShareParam`), consumes the shared image once from temporary Cache Storage (`poppopalette-share-temp`), immediately deletes it, and cleans the URL via `history.replaceState`.
- `app-photo-ui.js` — **Layer 4 (Photo Extract UI Controller)**. Isolated controller (`createPhotoExtractController`) managing photo/camera file inputs, scaled canvas preview, 5-chip candidates, 7×7px eyedropper marker, and canvas memory cleanup (`app-ui.js → app-photo-ui.js → palette-image-extract.js`).
- `app-variant-view.js` — **Layer 4 (Variant & Preview View)**. Plain-Japanese variant labels/hints (`VARIANT_CARD_HINTS`, `getVariantCardHint`, `getVariantDisplayLabel`), classic accent auto-adjust predicate (`shouldShowAccentAdjustNote`), mini-thumbnail grid renderer (`renderVariantGrid`), and live preview metadata renderer (`renderLivePreview`).
- `app-detail-view.js` — **Layer 4 (Detail Panel View)**. Isolated renderers for the 8-token per-color editor grid with DOM reuse (`ensureTokenGridStructure`, `renderTokenGrid`), 3-format code export preview (`renderExportPreview`), and saved history list with 4-color mini swatches & Japanese variant labels (`renderHistoryList`, `formatShortTimestamp`).
- `app-events.js` — **Layer 4 (UI Event Wiring)**. Isolated DOM event binder (`bindAppEvents`, `EVENT_MESSAGES`) for seed/preset input, mode/tab/variant switching, per-token overrides/reset, export tabs/copying, PNG share/download double-click guard, history save/restore/delete, and `photoExtractController.bindEvents()`.
- `app-ui.js` — **Layer 4 (UI & Events)**. Application state, startup orchestration, clipboard, theme variables, and delegation to `app-photo-ui.js`, `app-variant-view.js`, `app-detail-view.js`, `app-events.js`, `palette-card-export.js`, and `palette-share-target.js`.
- `index.html` — **Layer 4 (HTML Shell)**. PWA markup structure and classic 12-script loader (`./palette-oklch.js` → `./palette-adventure.js` → `./palette-core.js` → `./palette-storage.js` → `./palette-image-extract.js` → `./palette-card-export.js` → `./palette-share-target.js` → `./app-photo-ui.js` → `./app-variant-view.js` → `./app-detail-view.js` → `./app-events.js` → `./app-ui.js`); zero inline `<script>`.
- `styles.css` — **Layer 4 (Styles)**. Responsive 2-column/1-column layouts, photo extraction panel & 5-column candidate chips, Classic (3×2 / 2×3) and Adventure (2×2) mini-thumbnail grids, tab/note styling, and `--app-*` token consumption.
- `manifest.json` — PWA Web App Manifest (`standalone`, relative `./` paths, `share_target` POST `./share-target` for image files).
- `sw.js` — Offline-first Service Worker (`CACHE_NAME = "poppopalette-v1.7.4"`). Pre-caches static assets (including `./app-events.js`), intercepts POST `./share-target` into temporary cache `poppopalette-share-temp` with 303 redirect to `./?shared=1|invalid`, protects `SHARE_CACHE_NAME` on `activate`, and falls back `?shared=*` navigations to `./index.html`.
- `icon.svg` — Scalable vector icon (`any` / `maskable`).
- `ARCHITECTURE.md` — This design map.

---

## 2. Four-Layer Architecture & Dependency Rules

Dependencies flow strictly **downward only** (`app-ui.js [L4] → palette-storage.js [L3] → palette-core.js [L1/L2] → palette-adventure.js [L2] → palette-oklch.js [L2]`, `app-ui.js [L4] → app-photo-ui.js [L4] → palette-image-extract.js [L2]`, `app-ui.js [L4] → app-variant-view.js / app-detail-view.js / app-events.js / palette-card-export.js / palette-share-target.js [L4]`):

1. **`LAYER 1: CONFIG & CONSTANTS`** (`palette-core.js`) — `PALETTE_VARIANTS` (6 classic tastes) and `PALETTE_CONFIG` (schema v1.0 constants, WCAG thresholds, curves, 8 token definitions, quick presets).
2. **`LAYER 2: PURE LOGIC`** (`palette-core.js` → `palette-adventure.js` → `palette-oklch.js`; standalone `palette-image-extract.js`) — 0 references to `document`, `window`, or `localStorage`. `palette-core.js` delegates `"paper"` to `palette-oklch.js` and `"adv_*"` to `palette-adventure.js`.
3. **`LAYER 3: FORMATTERS & STORAGE`** (`palette-storage.js`) — 0 references to `document`. Serializes CSS/AI/JSON, deduplicates consecutive saves by 4-tuple `(seedHex, mode, variant, canonical overrides)`, and falls back legacy/unknown `variant` or missing `overrides` to `"standard"` / `{}`.
4. **`LAYER 4: UI & EVENTS`** (`index.html` + `app-ui.js` + `app-events.js` + `app-variant-view.js` + `app-detail-view.js` + `app-photo-ui.js` + `palette-card-export.js` + `palette-share-target.js` + `styles.css`) — `index.html` defines markup and 12-script load order; `app-events.js` wires DOM listeners; `app-variant-view.js` & `app-detail-view.js` render views; `app-photo-ui.js` handles photo canvas UI; `app-ui.js` orchestrates state/startup; `palette-card-export.js` & `palette-share-target.js` handle PNG sharing and incoming shares.

---

## 3. Data Flow

```text
Web Share Target POST -> [sw.js: temp cache] -> 303 ./?shared=1 -> [L4: palette-share-target.js: read & delete]
                                                                                     │
Local Photo/Camera / Shared Image -> [L4: app-photo-ui.js -> L2: palette-image-extract.js] -> picked seedHex
                                                                                                         │
User Input (Seed / Dark-Light / Tab / Variant / Per-Token / Copy / History) -> [L4: app-events.js] ──────┴─► [L4: app-ui.js]
  │
  ▼ [Layer 4: app-ui.js]
normalizeHexColor + normalizePaletteMode + normalizePaletteVariant (classic 6 or adv_*)
  │
  ▼ [Layer 2: palette-core.js -> palette-adventure.js -> palette-oklch.js]
generatePaletteVariants (6 classic) / generateAdventurePaletteVariants (4 adventure)
  └─► selected base PaletteRecord -> applyTokenOverrides(basePalette, overrides)
        └─► Effective PaletteRecord { version, id, name, seedHex, mode, variant, overrides, tokens, createdAt }
  │
  ├──► [Layer 4: app-variant-view.js] renderVariantGrid (+ getAdventureNote) / renderLivePreview
  ├──► [Layer 4: app-detail-view.js] renderTokenGrid / renderExportPreview / renderHistoryList
  ├──► [Layer 4: app-ui.js] applyThemeVariables / renderControlsState / startup orchestration
  ├──► [Layer 4: palette-card-export.js] buildPaletteCardModel -> Canvas 2D PNG -> Web Share / Download [non-persistent]
  ├──► [Layer 3: palette-storage.js] formatCssVariables / formatAiPrompt / formatPaletteJson
  └──► [Layer 3: palette-storage.js] appendPaletteToHistory [4-tuple dedup]
```

---

## 4. Fixed Data Schema (`v1.0`)

Preserve exact key names and casing for HatoSta compatibility:

```json
{
  "version": "1.0",
  "id": "pal_YYYYMMDD_HHMMSS_rand",
  "name": "Poppo Dark [補色パキッ] #2563EB",
  "seedHex": "#2563EB",
  "mode": "dark",
  "variant": "adv_complement",
  "overrides": {},
  "tokens": {
    "bg": "#0E1218",
    "surface": "#181C22",
    "surfaceHover": "#23272D",
    "border": "#3A3D43",
    "text": "#F4F5F7",
    "textMuted": "#B0B1B3",
    "accent": "#F9B800",
    "accentText": "#0F172A"
  },
  "createdAt": "2026-12-28T20:00:00+09:00"
}
```

- **Classic Variants (6)**: `standard`, `vivid`, `muted`, `soft`, `mono`, `paper`.
- **Adventure Variants (4 slots)**: `adv_complement` (`補色パキッ`), `adv_invert` (`反転の相棒`), `adv_bold` (`色面ドン`), and deterministic `adv_surprise_a{60|100|140|180|220|260|300}_b{0|90|180|270}_c{04|08|12}` (`おまかせ`). Missing or unknown `variant` falls back to `"standard"`.
- **Overrides & AI Prompt**: `overrides` stores only changed token keys (`{}` when unedited); AI prompt adds `customized="true"` only when `overrides` is non-empty.
- **WCAG 2.1 Guarantee**: All classic and adventure plans guarantee `text >= 7:1`, `textMuted >= 4.5:1`, `accentText >= 4.5:1`; `"paper"` and all `"adv_*"` plans additionally guarantee `accent >= 3.0:1` against both `bg` and `surface`.

---

## 5. HatoSta (Tauri / TypeScript) Porting Guide

- **Direct 1:1 Port (`palette-oklch.js`, `palette-adventure.js`, `palette-image-extract.js`, `palette-core.js` → `src/core/*.ts`)**:
  - **OKLCH**: `OKLCH_CONFIG`, `OklchColor`, `hexToOklch`, `oklchToHex`, `adjustAccentForSurfaceContrast`, `generatePaperTokens`
  - **Adventure**: `ADVENTURE_CONFIG`, `ADVENTURE_STATIC_VARIANTS`, `SURPRISE_KEY_PATTERN`, `isSurpriseVariant`, `isAdventureVariant`, `getAdventureVariantDefinition`, `isValidSurprisePair`, `parseSurpriseVariant`, `getValidSurpriseVariants`, `pickRandomSurpriseVariant`, `generateAdventureTokens`, `getAdventureNote`
  - **Image Extract**: `IMAGE_EXTRACT_CONFIG`, `computeScaledDimensions`, `extractDominantHexColors`, `sampleAverageHex`
  - **Core**: `PALETTE_VARIANTS`, `PALETTE_CONFIG`, `generatePalette`, `generatePaletteVariants`, `generateAdventurePaletteVariants`, `applyTokenOverrides`, `normalizePaletteVariant`, `isAdventureVariantKey`, `getContrastRatio`, `getContrastText`, `isSamePaletteKey`
- **Portable Serializers (`palette-storage.js` → `src/core/palette-formatters.ts`)**: `formatCssVariables`, `formatAiPrompt`, `formatPaletteJson`, `isValidPaletteRecord`, `normalizeStoredPaletteRecord`.
- **Replace in Tauri**: `palette-storage.js` `localStorage` adapters → Tauri store/SQLite; `index.html`, `app-ui.js`, `styles.css`, `sw.js` → HatoSta UI.
