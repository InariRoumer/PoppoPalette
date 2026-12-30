/**
 * @file app-variant-view.js
 * @layer LAYER 4 (Variant & Preview View)
 * @responsibility Plain-Japanese variant labels/hints, classic accent auto-adjust note predicate, mini-thumbnail variant card grid rendering (classic 6 / adventure 4 with sibling reroll button), and live UI preview metadata rendering.
 * @inputs Active PaletteRecord list, selected variant key, active tab, overrides, DOM container refs, and injected helper functions (getAdventureNote, getContrastRatio, onRerollSurprise, doc).
 * @outputs Plain-Japanese hint/label strings, auto-adjust boolean predicate, and updated variant/preview DOM via globalThis.PoppoPaletteVariantView and CommonJS module.exports.
 * @dependencies None required at load time (accepts optional palette-core / palette-adventure helpers via arguments or global fallback).
 */

// === [LAYER 4: VARIANT & PREVIEW VIEW] ===

(function initializePoppoPaletteVariantView(globalScope) {
  /** Plain-Japanese 1-line guide copy shown on each variant card (replaces internal variant IDs). */
  const VARIANT_CARD_HINTS = Object.freeze({
    standard: "迷ったらこれ",
    vivid: "メリハリ強めの鮮やか系",
    muted: "落ち着いた大人トーン",
    soft: "優しく軽やかな雰囲気",
    mono: "色味ひかえめのシック系",
    paper: "ボタンが映える静かな配色",
    adv_complement: "ボタンがいちばん目立つ",
    adv_invert: "背景をガラッと変える",
    adv_bold: "選んだ色を全面に",
  });

  /** Fallback Japanese labels when palette-core is not injected in standalone CLI tests. */
  const VARIANT_FALLBACK_LABELS = Object.freeze({
    standard: "標準",
    vivid: "ビビッド",
    muted: "くすみ",
    soft: "やわらか",
    mono: "モノトーン寄り",
    paper: "紙とインク",
    adv_complement: "補色パキッ",
    adv_invert: "反転の相棒",
    adv_bold: "色面ドン",
  });

  /** UI constants for WCAG AA/AAA preview badge thresholds and surprise prefix detection. */
  const VARIANT_VIEW_CONFIG = Object.freeze({
    surprisePrefix: "adv_surprise_", // Matches deterministic surprise keys adv_surprise_a*_b*_c*.
    surpriseCardHint: "引くたびに変わる", // Card subtitle for the dynamic surprise slot.
    surpriseDisplayLabel: "おまかせ", // Display label for any deterministic surprise key.
    defaultMinimumAccentContrast: 4.5, // WCAG 2.1 AA minimum ratio for normal text on accent button.
    aaaContrastThreshold: 7.0, // WCAG 2.1 AAA threshold displayed on the preview badge.
  });

  function resolveGetVariantDef(core) {
    if (core && typeof core.getPaletteVariantDefinition === "function") return core.getPaletteVariantDefinition;
    const ns = globalScope && globalScope.PoppoPaletteCore;
    if (ns && typeof ns.getPaletteVariantDefinition === "function") return ns.getPaletteVariantDefinition;
    return globalScope && typeof globalScope.getPaletteVariantDefinition === "function" ? globalScope.getPaletteVariantDefinition : null;
  }

  function resolveIsAdventureKey(variantKey, core) {
    if (core && typeof core.isAdventureVariantKey === "function") return core.isAdventureVariantKey(variantKey);
    if (globalScope && typeof globalScope.isAdventureVariantKey === "function") return globalScope.isAdventureVariantKey(variantKey);
    return typeof variantKey === "string" && variantKey.startsWith("adv_");
  }

  function resolveIsSurpriseKey(variantKey, customFn) {
    if (typeof customFn === "function") return customFn(variantKey);
    const adv = globalScope && globalScope.PoppoPaletteAdventure;
    if (adv && typeof adv.isSurpriseVariant === "function") return adv.isSurpriseVariant(variantKey);
    return typeof variantKey === "string" && variantKey.startsWith(VARIANT_VIEW_CONFIG.surprisePrefix);
  }

  /**
   * Returns the plain-Japanese 1-line guide hint for a variant card.
   * @param {string} variantKey
   * @returns {string}
   */
  function getVariantCardHint(variantKey) {
    if (typeof variantKey !== "string") return "";
    if (variantKey.startsWith(VARIANT_VIEW_CONFIG.surprisePrefix)) return VARIANT_VIEW_CONFIG.surpriseCardHint;
    return Object.prototype.hasOwnProperty.call(VARIANT_CARD_HINTS, variantKey) ? VARIANT_CARD_HINTS[variantKey] : "";
  }

  /**
   * Returns the plain-Japanese display label for a variant without exposing
   * internal variant IDs. Falls back to "標準" for unknown keys.
   * @param {string} variantKey
   * @param {Object} [core]
   * @returns {string}
   */
  function getVariantDisplayLabel(variantKey, core) {
    const getDef = resolveGetVariantDef(core);
    if (getDef) {
      const definition = getDef(variantKey);
      return definition && typeof definition.label === "string" ? definition.label : "";
    }
    if (typeof variantKey === "string" && variantKey.startsWith(VARIANT_VIEW_CONFIG.surprisePrefix)) {
      return VARIANT_VIEW_CONFIG.surpriseDisplayLabel;
    }
    return typeof variantKey === "string" && Object.prototype.hasOwnProperty.call(VARIANT_FALLBACK_LABELS, variantKey)
      ? VARIANT_FALLBACK_LABELS[variantKey]
      : VARIANT_FALLBACK_LABELS.standard;
  }

  /**
   * Determines whether the 1-line accent auto-adjust note should be visible in
   * the live UI preview (classic tab AND no accent override AND accent !== seedHex).
   * @param {Object} paletteRecord
   * @param {string} activeTab
   * @param {Object} [overrides]
   * @returns {boolean}
   */
  function shouldShowAccentAdjustNote(paletteRecord, activeTab, overrides) {
    if (activeTab !== "classic" || !paletteRecord || !paletteRecord.tokens) return false;
    const rawOverrides = overrides !== undefined ? overrides : paletteRecord.overrides;
    const hasAccentOverride = Boolean(
      rawOverrides && typeof rawOverrides === "object" && Object.prototype.hasOwnProperty.call(rawOverrides, "accent") &&
      typeof rawOverrides.accent === "string" && /^#[0-9A-Fa-f]{6}$/.test(rawOverrides.accent.trim())
    );
    if (hasAccentOverride) return false;
    const accentHex = typeof paletteRecord.tokens.accent === "string" ? paletteRecord.tokens.accent.toUpperCase() : "";
    const seedHex = typeof paletteRecord.seedHex === "string" ? paletteRecord.seedHex.toUpperCase() : "";
    return accentHex.length > 0 && seedHex.length > 0 && accentHex !== seedHex;
  }

  function createSpan(doc, className) {
    const el = doc.createElement("span");
    el.className = className;
    return el;
  }

  function createMiniThumbnail(doc, tokens) {
    const miniPreview = createSpan(doc, "variant-mini-preview");
    miniPreview.setAttribute("aria-hidden", "true");
    [
      ["--thumb-bg", tokens.bg], ["--thumb-surface", tokens.surface], ["--thumb-border", tokens.border],
      ["--thumb-text", tokens.text], ["--thumb-text-muted", tokens.textMuted],
      ["--thumb-accent", tokens.accent], ["--thumb-accent-text", tokens.accentText],
    ].forEach(([prop, val]) => miniPreview.style.setProperty(prop, val));

    const miniSurface = createSpan(doc, "variant-mini-surface");
    const miniLines = createSpan(doc, "variant-mini-lines");
    miniLines.appendChild(createSpan(doc, "variant-mini-line is-primary"));
    miniLines.appendChild(createSpan(doc, "variant-mini-line is-muted"));
    const miniButton = createSpan(doc, "variant-mini-button");
    miniButton.appendChild(createSpan(doc, "variant-mini-button-ink"));
    miniSurface.appendChild(miniLines);
    miniSurface.appendChild(miniButton);
    miniPreview.appendChild(miniSurface);
    return miniPreview;
  }

  /**
   * Renders the Classic (6) or Adventure (4) mini-thumbnail variant card grid,
   * active tab attributes, 1-line adventure note, and sibling surprise reroll button.
   * @param {{ variantGrid: HTMLElement, activeVariantLabel?: HTMLElement, tabClassicButton?: HTMLElement, tabAdventureButton?: HTMLElement, adventureToolbar?: HTMLElement, adventureNoteBanner?: HTMLElement, adventureNote?: HTMLElement, variants: Object[], activeVariant: string, activeTab: "classic"|"adventure", seedHex: string, core?: Object, isSurpriseVariant?: Function, getAdventureNote?: Function, onRerollSurprise?: Function, doc?: Document }} options
   * @returns {void}
   */
  function renderVariantGrid(options) {
    const opts = options || {};
    const doc = opts.doc || (typeof document !== "undefined" ? document : null);
    if (!doc || !opts.variantGrid) return;

    const isAdventureTab = opts.activeTab === "adventure";
    const activeRecords = Array.isArray(opts.variants) ? opts.variants : [];
    const selectedVariantKey = opts.activeVariant;
    const noteElement = opts.adventureNoteBanner || opts.adventureNote || null;

    if (opts.activeVariantLabel) opts.activeVariantLabel.textContent = getVariantDisplayLabel(selectedVariantKey, opts.core);
    if (opts.tabClassicButton) opts.tabClassicButton.setAttribute("aria-selected", String(!isAdventureTab));
    if (opts.tabAdventureButton) opts.tabAdventureButton.setAttribute("aria-selected", String(isAdventureTab));
    if (opts.adventureToolbar) opts.adventureToolbar.hidden = !isAdventureTab;
    if (opts.variantGrid.classList) opts.variantGrid.classList.toggle("is-adventure-grid", isAdventureTab);

    const getAdvNoteFn = typeof opts.getAdventureNote === "function"
      ? opts.getAdventureNote
      : globalScope && globalScope.PoppoPaletteAdventure && globalScope.PoppoPaletteAdventure.getAdventureNote;
    const noteText = resolveIsAdventureKey(selectedVariantKey, opts.core) && typeof getAdvNoteFn === "function"
      ? getAdvNoteFn(selectedVariantKey, opts.seedHex)
      : "";
    if (noteElement) {
      noteElement.textContent = noteText;
      noteElement.hidden = noteText.length === 0;
    }

    const fragment = doc.createDocumentFragment();
    const getDef = resolveGetVariantDef(opts.core);
    activeRecords.forEach((variantRecord) => {
      const variantDef = getDef ? getDef(variantRecord.variant) : { key: variantRecord.variant };
      const dataVariantKey = variantDef && variantDef.key ? variantDef.key : variantRecord.variant;
      const displayLabel = getVariantDisplayLabel(variantRecord.variant, opts.core);
      const cardHint = getVariantCardHint(variantRecord.variant);
      const isSelected = variantRecord.variant === selectedVariantKey;
      const isSurpriseCard = resolveIsSurpriseKey(variantRecord.variant, opts.isSurpriseVariant);

      const variantButton = doc.createElement("button");
      variantButton.type = "button";
      variantButton.className = isSurpriseCard ? "variant-card variant-card-surprise-select" : "variant-card";
      variantButton.setAttribute("data-variant", dataVariantKey);
      variantButton.setAttribute("aria-pressed", String(isSelected));
      variantButton.setAttribute("aria-label", cardHint ? `配色バリエーション ${displayLabel}（${cardHint}）` : `配色バリエーション ${displayLabel}`);

      const labelElement = createSpan(doc, "variant-label");
      labelElement.textContent = displayLabel;
      const keyElement = createSpan(doc, "variant-key");
      keyElement.textContent = cardHint;
      variantButton.appendChild(createMiniThumbnail(doc, variantRecord.tokens));
      variantButton.appendChild(labelElement);
      variantButton.appendChild(keyElement);

      if (isSurpriseCard) {
        const surpriseSlot = doc.createElement("div");
        surpriseSlot.className = isSelected ? "variant-card-slot is-surprise-slot is-selected" : "variant-card-slot is-surprise-slot";
        const rerollButton = doc.createElement("button");
        rerollButton.type = "button";
        rerollButton.className = "variant-reroll-button";
        rerollButton.setAttribute("data-action", "reroll-surprise");
        rerollButton.setAttribute("aria-label", "別のおまかせ配色を引き直す");
        rerollButton.textContent = "↻ 引き直す";
        rerollButton.addEventListener("click", (clickEvent) => {
          clickEvent.stopPropagation();
          if (typeof opts.onRerollSurprise === "function") opts.onRerollSurprise();
        });
        surpriseSlot.appendChild(variantButton);
        surpriseSlot.appendChild(rerollButton);
        fragment.appendChild(surpriseSlot);
      } else {
        fragment.appendChild(variantButton);
      }
    });
    opts.variantGrid.replaceChildren(fragment);
  }

  /**
   * Updates the live UI preview metadata: mode/Japanese label header, WCAG
   * contrast badge (with AA未満 warning), and classic accent auto-adjust note.
   * @param {{ paletteRecord: Object, activeTab: "classic"|"adventure", overrides?: Object, previewModeLabel?: HTMLElement, previewAccentAdjustNote?: HTMLElement, accentContrastBadge?: HTMLElement, getContrastRatio: Function, minimumAccentContrast?: number, core?: Object }} options
   * @returns {void}
   */
  function renderLivePreview(options) {
    const opts = options || {};
    const record = opts.paletteRecord;
    const contrastFn = typeof opts.getContrastRatio === "function"
      ? opts.getContrastRatio
      : globalScope && typeof globalScope.getContrastRatio === "function" ? globalScope.getContrastRatio : null;
    if (!record || !record.tokens || !contrastFn) return;

    const minAccent = typeof opts.minimumAccentContrast === "number" ? opts.minimumAccentContrast : VARIANT_VIEW_CONFIG.defaultMinimumAccentContrast;
    const accentRatio = contrastFn(record.tokens.accentText, record.tokens.accent);
    const textBgRatio = contrastFn(record.tokens.text, record.tokens.bg);
    const isBelowAa = accentRatio < minAccent;
    const wcagGrade = accentRatio >= VARIANT_VIEW_CONFIG.aaaContrastThreshold ? "AAA" : accentRatio >= minAccent ? "AA" : "AA未満";

    if (opts.previewModeLabel) opts.previewModeLabel.textContent = `${record.mode} / ${getVariantDisplayLabel(record.variant, opts.core)} / ${record.seedHex}`;
    if (opts.previewAccentAdjustNote) opts.previewAccentAdjustNote.hidden = !shouldShowAccentAdjustNote(record, opts.activeTab, opts.overrides);
    if (opts.accentContrastBadge) {
      opts.accentContrastBadge.textContent = `Contrast ${accentRatio.toFixed(1)}:1 (${wcagGrade})`;
      if (opts.accentContrastBadge.classList) opts.accentContrastBadge.classList.toggle("is-contrast-warning", isBelowAa);
      opts.accentContrastBadge.setAttribute("title", `accentText/accent: ${accentRatio.toFixed(1)}:1 | text/bg: ${textBgRatio.toFixed(1)}:1`);
    }
  }

  const variantViewApi = Object.freeze({
    VARIANT_CARD_HINTS, VARIANT_VIEW_CONFIG,
    getVariantCardHint, getVariantDisplayLabel, shouldShowAccentAdjustNote, renderVariantGrid, renderLivePreview,
  });

  if (typeof module !== "undefined" && module.exports) module.exports = variantViewApi;
  if (globalScope && typeof globalScope === "object") globalScope.PoppoPaletteVariantView = variantViewApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
