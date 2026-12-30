/**
 * @file app-events.js
 * @layer LAYER 4 (UI Event Wiring)
 * @responsibility Binds all DOM event listeners for seed/preset input, mode/tab/variant switching, per-token overrides/reset, export tabs/copying, PNG card share/download (with double-click guard), history save/restore/delete, and photo extraction controller wiring.
 * @inputs Options object containing domElements, state, photoExtractController, actions, core, adventure, storage, variantView, and cardExport helpers.
 * @outputs Bound DOM event listeners via globalThis.PoppoPaletteEvents.bindAppEvents and CommonJS module.exports.
 * @dependencies None required at load time (receives collaborators via options arguments).
 */

// === [LAYER 4: UI EVENT WIRING] ===

(function initializePoppoPaletteEvents(globalScope) {
  /** Exact user-facing validation and toast copy preserved from app-ui.js. */
  const EVENT_MESSAGES = Object.freeze({
    invalidHex: "#RRGGBB 形式（6桁の16進数）で入力してください", // Shown inline when seed HEX input fails 6-digit validation.
    resetAllDone: "微調整をすべてリセットしました", // Toast after clearing all per-token overrides.
    copiedCss: "CSS変数をコピーしました", // Toast after copying CSS custom properties.
    copiedAi: "AI指示用テキストをコピーしました", // Toast after copying AI prompt text.
    copiedJson: "JSONデータをコピーしました", // Toast after copying schema v1.0 JSON.
    historyDuplicate: "直前の履歴と同じ配色のため保存をスキップしました", // Toast when consecutive 4-tuple dedup skips save.
    historySaveFailed: "履歴の保存に失敗しました（ストレージ容量を確認してください）", // Toast when localStorage write fails.
    historyDeleted: "履歴を削除しました", // Toast after deleting a saved history entry.
    cardShared: "パレット画像を共有しました", // Toast when Web Share API shares PNG card.
    cardDownloaded: "パレット画像を保存しました", // Toast when PNG card falls back to download.
    cardExportFailed: "パレット画像の作成に失敗しました", // Toast when PNG card export fails or throws.
  });

  function bindSeedAndModeEvents(domElements, state, actions, core, photoExtractController) {
    domElements.seedColorPicker.addEventListener("input", (inputEvent) => {
      const normalizedHex = core.normalizeHexColor(inputEvent.target.value);
      if (normalizedHex) {
        domElements.seedHexInput.value = normalizedHex;
        actions.updatePaletteAndRender(normalizedHex, state.mode, state.variant, {});
      }
    });

    domElements.seedHexInput.addEventListener("input", (inputEvent) => {
      const normalizedHex = core.normalizeHexColor(inputEvent.target.value.trim());
      if (normalizedHex) {
        actions.updatePaletteAndRender(normalizedHex, state.mode, state.variant, {});
      } else {
        domElements.seedHexInput.setAttribute("aria-invalid", "true");
        domElements.hexValidationMessage.textContent = EVENT_MESSAGES.invalidHex;
      }
    });

    domElements.seedHexInput.addEventListener("blur", () => {
      const normalizedHex = core.normalizeHexColor(domElements.seedHexInput.value);
      domElements.seedHexInput.value = normalizedHex || state.seedHex;
      domElements.seedHexInput.setAttribute("aria-invalid", "false");
      domElements.hexValidationMessage.textContent = "";
    });

    domElements.presetList.addEventListener("click", (clickEvent) => {
      const clickedButton = clickEvent.target.closest(".preset-swatch");
      if (!clickedButton) return;
      const presetHex = core.normalizeHexColor(clickedButton.getAttribute("data-hex") || "");
      if (presetHex) {
        domElements.seedHexInput.value = presetHex;
        actions.updatePaletteAndRender(presetHex, state.mode, state.variant, {});
      }
    });

    if (photoExtractController && typeof photoExtractController.bindEvents === "function") {
      photoExtractController.bindEvents();
    }

    [domElements.modeDarkButton, domElements.modeLightButton].forEach((modeButton) => {
      modeButton.addEventListener("click", () => {
        const targetMode = core.normalizePaletteMode(modeButton.getAttribute("data-mode") || "dark");
        if (targetMode !== state.mode) {
          actions.updatePaletteAndRender(state.seedHex, targetMode, state.variant, {});
        }
      });
    });
  }

  function bindVariantAndTokenEvents(domElements, state, actions, core, adventure) {
    [domElements.tabClassicButton, domElements.tabAdventureButton].forEach((tabButton) => {
      tabButton.addEventListener("click", () => {
        const targetTab = tabButton.getAttribute("data-variant-tab");
        if (!targetTab || targetTab === state.activeVariantTab) return;
        state.activeVariantTab = targetTab;
        state.overrides = {};
        state.variant = targetTab === "adventure" ? state.lastAdventureVariant : state.lastClassicVariant;
        actions.applySelectedPaletteAndRender();
      });
    });

    domElements.variantGrid.addEventListener("click", (clickEvent) => {
      if (clickEvent.target.closest(".variant-reroll-button")) return;
      const variantCard = clickEvent.target.closest(".variant-card");
      if (!variantCard) return;
      const targetVariant = core.normalizePaletteVariant(variantCard.getAttribute("data-variant"));
      if (targetVariant !== state.variant || core.hasTokenOverrides(state.overrides)) {
        state.variant = targetVariant;
        if (core.isAdventureVariantKey(targetVariant)) {
          state.lastAdventureVariant = targetVariant;
          if (adventure.isSurpriseVariant(targetVariant)) state.surpriseVariant = targetVariant;
        } else {
          state.lastClassicVariant = targetVariant;
        }
        state.overrides = {};
        actions.applySelectedPaletteAndRender();
      }
    });

    domElements.tokenGrid.addEventListener("input", (inputEvent) => {
      const pickerInput = inputEvent.target.closest(".token-color-input");
      if (!pickerInput) return;
      const tokenKey = pickerInput.getAttribute("data-token-picker-key");
      const normalizedHex = core.normalizeHexColor(pickerInput.value);
      if (tokenKey && normalizedHex) {
        state.overrides = { ...state.overrides, [tokenKey]: normalizedHex };
        actions.applySelectedPaletteAndRender();
      }
    });

    domElements.tokenGrid.addEventListener("click", (clickEvent) => {
      const resetButton = clickEvent.target.closest(".token-reset-button");
      if (resetButton) {
        const resetKey = resetButton.getAttribute("data-token-reset-key");
        if (resetKey && Object.prototype.hasOwnProperty.call(state.overrides, resetKey)) {
          const nextOverrides = { ...state.overrides };
          delete nextOverrides[resetKey];
          state.overrides = nextOverrides;
          actions.applySelectedPaletteAndRender();
          actions.showToast(`${resetKey} を自動生成値に戻しました`);
        }
        return;
      }

      const copyButton = clickEvent.target.closest(".token-copy-button");
      if (copyButton) {
        const tokenKey = copyButton.getAttribute("data-token-copy-key");
        const tokenHex = copyButton.getAttribute("data-token-copy-hex");
        if (tokenKey && tokenHex) {
          actions.copyTextToClipboard(tokenHex, `${tokenHex} (${tokenKey}) をコピーしました`);
        }
      }
    });

    domElements.resetAllOverridesButton.addEventListener("click", () => {
      if (!core.hasTokenOverrides(state.overrides)) return;
      state.overrides = {};
      actions.applySelectedPaletteAndRender();
      actions.showToast(EVENT_MESSAGES.resetAllDone);
    });
  }

  function bindExportAndHistoryEvents(domElements, state, actions, core, storage, variantView, cardExport) {
    domElements.copyCssButton.addEventListener("click", () => {
      actions.copyTextToClipboard(storage.formatCssVariables(state.currentPalette), EVENT_MESSAGES.copiedCss);
    });

    domElements.copyAiButton.addEventListener("click", () => {
      actions.copyTextToClipboard(storage.formatAiPrompt(state.currentPalette), EVENT_MESSAGES.copiedAi);
    });

    domElements.copyJsonButton.addEventListener("click", () => {
      actions.copyTextToClipboard(storage.formatPaletteJson(state.currentPalette), EVENT_MESSAGES.copiedJson);
    });

    domElements.previewTabButtons.forEach((tabButton) => {
      tabButton.addEventListener("click", () => {
        const selectedFormat = tabButton.getAttribute("data-format");
        if (selectedFormat) {
          state.activeExportTab = selectedFormat;
          actions.renderExportPreview(state.currentPalette);
        }
      });
    });

    domElements.saveHistoryButton.addEventListener("click", () => {
      const baseFreshRecord = core.generatePalette(state.seedHex, state.mode, state.variant);
      const freshRecord = core.applyTokenOverrides(baseFreshRecord, state.overrides);
      state.currentPalette = freshRecord;
      const saveResult = storage.appendPaletteToHistory(freshRecord);
      state.history = saveResult.history;
      actions.renderHistoryList();
      actions.renderExportPreview(state.currentPalette);

      if (saveResult.saved) {
        actions.showToast(`${freshRecord.name} を履歴に保存しました`);
      } else if (saveResult.reason === "duplicate") {
        actions.showToast(EVENT_MESSAGES.historyDuplicate);
      } else {
        actions.showToast(EVENT_MESSAGES.historySaveFailed);
      }
    });

    domElements.sharePaletteImageButton.addEventListener("click", async () => {
      const button = domElements.sharePaletteImageButton;
      if (button.disabled) return;
      button.disabled = true;
      try {
        const currentRecord = state.currentPalette;
        const displayLabel = variantView.getVariantDisplayLabel(currentRecord.variant);
        const result = await cardExport.exportPaletteCardImage(currentRecord, displayLabel);
        if (result.status === "shared") actions.showToast(EVENT_MESSAGES.cardShared);
        else if (result.status === "downloaded") actions.showToast(EVENT_MESSAGES.cardDownloaded);
        else if (result.status !== "cancelled") actions.showToast(EVENT_MESSAGES.cardExportFailed);
      } catch (_exportError) {
        actions.showToast(EVENT_MESSAGES.cardExportFailed);
      } finally {
        button.disabled = false;
      }
    });

    domElements.historyList.addEventListener("click", (clickEvent) => {
      const deleteButton = clickEvent.target.closest(".history-delete-button");
      if (deleteButton) {
        const deleteId = deleteButton.getAttribute("data-delete-id");
        if (deleteId) {
          state.history = storage.deletePaletteFromHistory(deleteId);
          actions.renderHistoryList();
          actions.showToast(EVENT_MESSAGES.historyDeleted);
        }
        return;
      }

      const restoreButton = clickEvent.target.closest(".history-restore-button");
      if (restoreButton) {
        const restoreId = restoreButton.getAttribute("data-restore-id");
        const matchedRecord = state.history.find((record) => record.id === restoreId);
        if (matchedRecord) {
          const restoredVariant = core.normalizePaletteVariant(matchedRecord.variant);
          const restoredOverrides = core.sanitizeTokenOverrides(matchedRecord.overrides);
          domElements.seedHexInput.value = matchedRecord.seedHex;
          actions.updatePaletteAndRender(matchedRecord.seedHex, matchedRecord.mode, restoredVariant, restoredOverrides);
          actions.showToast(`${matchedRecord.name} を復元しました`);
        }
      }
    });
  }

  /**
   * Attaches all PoppoPalette Layer 4 DOM event listeners using explicitly
   * injected DOM refs, mutable state, action callbacks, and helper modules.
   * @param {{ domElements: Object, state: Object, photoExtractController?: Object, actions: Object, core: Object, adventure: Object, storage: Object, variantView: Object, cardExport: Object }} options
   * @returns {void}
   */
  function bindAppEvents(options) {
    const opts = options || {};
    if (!opts.domElements || !opts.state || !opts.actions) return;
    bindSeedAndModeEvents(opts.domElements, opts.state, opts.actions, opts.core, opts.photoExtractController);
    bindVariantAndTokenEvents(opts.domElements, opts.state, opts.actions, opts.core, opts.adventure);
    bindExportAndHistoryEvents(
      opts.domElements, opts.state, opts.actions, opts.core, opts.storage, opts.variantView, opts.cardExport
    );
  }

  const eventsApi = Object.freeze({ EVENT_MESSAGES, bindAppEvents });

  if (typeof module !== "undefined" && module.exports) module.exports = eventsApi;
  if (globalScope && typeof globalScope === "object") globalScope.PoppoPaletteEvents = eventsApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
