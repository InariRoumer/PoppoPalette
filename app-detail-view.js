/**
 * @file app-detail-view.js
 * @layer LAYER 4 (Detail Panel View)
 * @responsibility Detail panel DOM renderers for the 8-token per-color editor grid (with DOM reuse), 3-format code export preview (CSS / AI / JSON), and saved palette history list (4-color mini swatches, Japanese variant labels, zero nested buttons).
 * @inputs Options objects carrying DOM containers, token metadata, PaletteRecord, overrides, history list, and injected formatter/label helpers (plus optional doc for CLI unit testing).
 * @outputs Updated detail panel DOM nodes and timestamp formatting helper exposed via globalThis.PoppoPaletteDetailView and CommonJS module.exports.
 * @dependencies None required at load time (accepts optional palette-core / palette-storage / app-variant-view helpers via options or global fallback).
 */

// === [LAYER 4: DETAIL PANEL VIEW] ===

(function initializePoppoPaletteDetailView(globalScope) {
  /** UI copy and formatting constants for detail panel rendering. */
  const DETAIL_VIEW_CONFIG = Object.freeze({
    editedBadgeLabel: "調整済", // Badge shown on token cards that have a manual override.
    resetTokenButtonLabel: "戻す", // Per-token reset button label matching existing UI.
    deleteHistoryButtonLabel: "×", // Compact symbol for per-history delete button.
    emptyHistoryMessage: "まだ履歴がありません。「履歴に保存」で現在の配色を記録できます。", // Empty-state copy when history is empty.
    minIsoTimestampLength: 16, // Minimum ISO-8601 length ("YYYY-MM-DDTHH:MM") needed to slice MM-DD HH:MM.
    swatchTokenKeys: Object.freeze(["bg", "surface", "accent", "text"]), // Fixed 4-chip order for history mini swatches.
  });

  function createEl(doc, tag, className, text) {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function resolveSanitizeOverrides(rawOverrides, customFn) {
    if (typeof customFn === "function") return customFn(rawOverrides);
    if (globalScope && typeof globalScope.sanitizeTokenOverrides === "function") return globalScope.sanitizeTokenOverrides(rawOverrides);
    if (!rawOverrides || typeof rawOverrides !== "object") return {};
    const cleaned = {};
    Object.keys(rawOverrides).forEach((key) => {
      const val = rawOverrides[key];
      if (typeof val === "string" && /^#[0-9A-Fa-f]{6}$/.test(val.trim())) cleaned[key] = val.trim().toUpperCase();
    });
    return cleaned;
  }

  function resolveNormalizeVariant(variantKey, customFn) {
    if (typeof customFn === "function") return customFn(variantKey);
    if (globalScope && typeof globalScope.normalizePaletteVariant === "function") return globalScope.normalizePaletteVariant(variantKey);
    return typeof variantKey === "string" && variantKey.length > 0 ? variantKey : "standard";
  }

  function resolveVariantDisplayLabel(variantKey, customFn) {
    if (typeof customFn === "function") return customFn(variantKey);
    const viewNs = globalScope && globalScope.PoppoPaletteVariantView;
    return viewNs && typeof viewNs.getVariantDisplayLabel === "function" ? viewNs.getVariantDisplayLabel(variantKey) : "標準";
  }

  /**
   * Formats an ISO-8601 timestamp into a compact "MM-DD HH:MM" label for history rows.
   * @param {string} isoTimestamp
   * @returns {string}
   */
  function formatShortTimestamp(isoTimestamp) {
    if (typeof isoTimestamp !== "string" || isoTimestamp.length < DETAIL_VIEW_CONFIG.minIsoTimestampLength) return "";
    return `${isoTimestamp.slice(5, 10)} ${isoTimestamp.slice(11, 16)}`;
  }

  /**
   * Builds the 8-token card DOM structure inside tokenGrid once and reuses
   * existing DOM nodes on subsequent renders when the card count already matches.
   * @param {{ tokenGrid: HTMLElement, tokenMetaList: Array<{ key: string, description: string }>, doc?: Document }} options
   * @returns {void}
   */
  function ensureTokenGridStructure(options) {
    const opts = options || {};
    const doc = opts.doc || (typeof document !== "undefined" ? document : null);
    const tokenGrid = opts.tokenGrid;
    const tokenMetaList = Array.isArray(opts.tokenMetaList) ? opts.tokenMetaList : [];
    if (!doc || !tokenGrid || tokenMetaList.length === 0 || tokenGrid.children.length === tokenMetaList.length) return;

    const fragment = doc.createDocumentFragment();
    tokenMetaList.forEach((definition) => {
      const tokenCard = createEl(doc, "div", "token-card");
      tokenCard.setAttribute("data-token-key", definition.key);

      const pickerLabel = createEl(doc, "label", "token-picker-label");
      pickerLabel.setAttribute("title", `${definition.key} (${definition.description}) の色を微調整`);
      const pickerInput = createEl(doc, "input", "token-color-input");
      pickerInput.type = "color";
      pickerInput.setAttribute("data-token-picker-key", definition.key);
      pickerInput.setAttribute("aria-label", `${definition.key} (${definition.description}) の色を編集`);
      pickerLabel.appendChild(pickerInput);

      const metaContainer = createEl(doc, "div", "token-meta");
      const keyRow = createEl(doc, "div", "token-key-row");
      const editedBadge = createEl(doc, "span", "token-edited-badge", DETAIL_VIEW_CONFIG.editedBadgeLabel);
      editedBadge.hidden = true;
      keyRow.appendChild(createEl(doc, "span", "token-key", definition.key));
      keyRow.appendChild(editedBadge);
      metaContainer.appendChild(keyRow);
      metaContainer.appendChild(createEl(doc, "span", "token-description", definition.description));

      const actionsContainer = createEl(doc, "div", "token-actions");
      const copyButton = createEl(doc, "button", "token-copy-button");
      copyButton.type = "button";
      copyButton.setAttribute("data-token-copy-key", definition.key);

      const resetButton = createEl(doc, "button", "token-reset-button", DETAIL_VIEW_CONFIG.resetTokenButtonLabel);
      resetButton.type = "button";
      resetButton.setAttribute("data-token-reset-key", definition.key);
      resetButton.setAttribute("aria-label", `${definition.key} の微調整を元に戻す`);
      resetButton.hidden = true;

      actionsContainer.appendChild(copyButton);
      actionsContainer.appendChild(resetButton);
      tokenCard.appendChild(pickerLabel);
      tokenCard.appendChild(metaContainer);
      tokenCard.appendChild(actionsContainer);
      fragment.appendChild(tokenCard);
    });
    tokenGrid.replaceChildren(fragment);
  }

  /**
   * Renders the 8-token per-color editor grid values, override badges, per-token
   * reset buttons, and global reset-all button disabled state.
   * @param {{ tokenGrid: HTMLElement, tokenMetaList: Array<{ key: string, description: string }>, paletteRecord: Object, overrides?: Object, resetAllOverridesButton?: HTMLButtonElement, sanitizeTokenOverrides?: Function, doc?: Document }} options
   * @returns {void}
   */
  function renderTokenGrid(options) {
    const opts = options || {};
    const record = opts.paletteRecord;
    const tokenGrid = opts.tokenGrid;
    const tokenMetaList = Array.isArray(opts.tokenMetaList) ? opts.tokenMetaList : [];
    if (!record || !record.tokens || !tokenGrid || tokenMetaList.length === 0) return;

    ensureTokenGridStructure({ tokenGrid, tokenMetaList, doc: opts.doc });

    const rawOverrides = opts.overrides !== undefined ? opts.overrides : record.overrides;
    const activeOverrides = resolveSanitizeOverrides(rawOverrides, opts.sanitizeTokenOverrides);
    if (opts.resetAllOverridesButton) opts.resetAllOverridesButton.disabled = Object.keys(activeOverrides).length === 0;

    tokenMetaList.forEach((definition) => {
      const hexValue = record.tokens[definition.key];
      const isOverridden = Object.prototype.hasOwnProperty.call(activeOverrides, definition.key);
      const tokenCard = tokenGrid.querySelector(`.token-card[data-token-key="${definition.key}"]`);
      if (!tokenCard) return;

      if (tokenCard.classList) tokenCard.classList.toggle("is-customized", isOverridden);
      const pickerLabel = tokenCard.querySelector(".token-picker-label");
      if (pickerLabel) pickerLabel.style.backgroundColor = hexValue;
      const pickerInput = tokenCard.querySelector(".token-color-input");
      if (pickerInput && String(pickerInput.value || "").toUpperCase() !== hexValue) pickerInput.value = hexValue;
      const editedBadge = tokenCard.querySelector(".token-edited-badge");
      if (editedBadge) editedBadge.hidden = !isOverridden;
      const copyButton = tokenCard.querySelector(".token-copy-button");
      if (copyButton) {
        copyButton.textContent = hexValue;
        copyButton.setAttribute("data-token-copy-hex", hexValue);
        copyButton.setAttribute("aria-label", `${definition.key} (${definition.description}) ${hexValue} をコピー`);
      }
      const resetButton = tokenCard.querySelector(".token-reset-button");
      if (resetButton) resetButton.hidden = !isOverridden;
    });
  }

  /**
   * Renders the code export preview (active tabbed `<pre>` output plus optional
   * dedicated CSS / AI / JSON code elements for standalone consumers).
   * @param {{ paletteRecord: Object, activeExportTab?: "css"|"ai"|"json", exportCodePreview?: HTMLElement, previewTabButtons?: HTMLElement[], cssCodeEl?: HTMLElement, aiCodeEl?: HTMLElement, jsonCodeEl?: HTMLElement, formatCssVariables: Function, formatAiPrompt: Function, formatPaletteJson: Function }} options
   * @returns {void}
   */
  function renderExportPreview(options) {
    const opts = options || {};
    const record = opts.paletteRecord;
    if (!record) return;

    const activeTab = opts.activeExportTab || "ai";
    if (opts.exportCodePreview) {
      let formattedOutput = "";
      if (activeTab === "css" && typeof opts.formatCssVariables === "function") formattedOutput = opts.formatCssVariables(record);
      else if (activeTab === "json" && typeof opts.formatPaletteJson === "function") formattedOutput = opts.formatPaletteJson(record);
      else if (typeof opts.formatAiPrompt === "function") formattedOutput = opts.formatAiPrompt(record);
      opts.exportCodePreview.textContent = formattedOutput;
    }

    if (Array.isArray(opts.previewTabButtons)) {
      opts.previewTabButtons.forEach((tabButton) => {
        tabButton.setAttribute("aria-selected", String(tabButton.getAttribute("data-format") === activeTab));
      });
    }
    if (opts.cssCodeEl && typeof opts.formatCssVariables === "function") opts.cssCodeEl.textContent = opts.formatCssVariables(record);
    if (opts.aiCodeEl && typeof opts.formatAiPrompt === "function") opts.aiCodeEl.textContent = opts.formatAiPrompt(record);
    if (opts.jsonCodeEl && typeof opts.formatPaletteJson === "function") opts.jsonCodeEl.textContent = opts.formatPaletteJson(record);
  }

  /**
   * Renders the saved palette history list (empty state or rows with 4-color
   * mini swatches, Japanese variant labels, and sibling restore/delete buttons).
   * @param {{ historyList: HTMLElement, historyCount?: HTMLElement, historyCountEl?: HTMLElement, history: Object[], getVariantDisplayLabel?: Function, normalizePaletteVariant?: Function, doc?: Document }} options
   * @returns {void}
   */
  function renderHistoryList(options) {
    const opts = options || {};
    const doc = opts.doc || (typeof document !== "undefined" ? document : null);
    const historyList = opts.historyList;
    if (!doc || !historyList) return;

    const historyRecords = Array.isArray(opts.history) ? opts.history : [];
    const countElement = opts.historyCount || opts.historyCountEl || null;
    if (countElement) countElement.textContent = `${historyRecords.length}件`;

    if (historyRecords.length === 0) {
      historyList.replaceChildren(createEl(doc, "li", "history-empty", DETAIL_VIEW_CONFIG.emptyHistoryMessage));
      return;
    }

    const fragment = doc.createDocumentFragment();
    historyRecords.forEach((record) => {
      const normalizedVariant = resolveNormalizeVariant(record.variant, opts.normalizePaletteVariant);
      const listItem = createEl(doc, "li", "history-item");

      const restoreButton = createEl(doc, "button", "history-restore-button");
      restoreButton.type = "button";
      restoreButton.setAttribute("data-restore-id", record.id);
      restoreButton.setAttribute("aria-label", `${record.name} を復元`);

      const swatchStrip = createEl(doc, "span", "history-swatch-strip");
      swatchStrip.setAttribute("aria-hidden", "true");
      DETAIL_VIEW_CONFIG.swatchTokenKeys.forEach((tokenKey) => {
        const chipElement = doc.createElement("span");
        chipElement.style.backgroundColor = record.tokens ? record.tokens[tokenKey] : "";
        swatchStrip.appendChild(chipElement);
      });

      const infoContainer = createEl(doc, "span", "history-info");
      infoContainer.appendChild(createEl(doc, "span", "history-name", record.name));
      infoContainer.appendChild(createEl(
        doc, "span", "history-submeta",
        `${record.mode} · ${resolveVariantDisplayLabel(normalizedVariant, opts.getVariantDisplayLabel)} · ${formatShortTimestamp(record.createdAt)}`
      ));

      restoreButton.appendChild(swatchStrip);
      restoreButton.appendChild(infoContainer);

      const deleteButton = createEl(doc, "button", "history-delete-button", DETAIL_VIEW_CONFIG.deleteHistoryButtonLabel);
      deleteButton.type = "button";
      deleteButton.setAttribute("data-delete-id", record.id);
      deleteButton.setAttribute("aria-label", `${record.name} を履歴から削除`);

      listItem.appendChild(restoreButton);
      listItem.appendChild(deleteButton);
      fragment.appendChild(listItem);
    });
    historyList.replaceChildren(fragment);
  }

  const detailViewApi = Object.freeze({
    DETAIL_VIEW_CONFIG, formatShortTimestamp,
    ensureTokenGridStructure, renderTokenGrid, renderExportPreview, renderHistoryList,
  });

  if (typeof module !== "undefined" && module.exports) module.exports = detailViewApi;
  if (globalScope && typeof globalScope === "object") globalScope.PoppoPaletteDetailView = detailViewApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
