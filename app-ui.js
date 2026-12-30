/**
 * @file app-ui.js
 * @layer LAYER 4 (UI & EVENTS)
 * @responsibility DOM描画・イベント配線・タブ/履歴/個別微調整/ローカル写真色抽出/パレット画像共有/Web Share Target受信のUI制御
 * @inputs ユーザー操作（DOMイベント）、画像File、共有画像Blob、PoppoPaletteCore / PoppoPaletteAdventure / PoppoPaletteStorage / PoppoPaletteImageExtract / PoppoPaletteCardExport / PoppoPaletteShareTarget
 * @outputs DOM更新、CSSカスタムプロパティ反映、クリップボードコピー、PNG共有・保存呼び出し、localStorage永続化呼び出し
 * @dependencies ./palette-oklch.js, ./palette-adventure.js, ./palette-core.js, ./palette-storage.js, ./palette-image-extract.js, ./palette-card-export.js, ./palette-share-target.js
 */
// === [LAYER 4: UI & EVENTS] ===

    const {
      formatCssVariables,
      formatAiPrompt,
      formatPaletteJson,
      loadPaletteHistory,
      appendPaletteToHistory,
      deletePaletteFromHistory,
    } = globalThis.PoppoPaletteStorage;

    const {
      DEFAULT_SURPRISE_VARIANT,
      isSurpriseVariant,
      pickRandomSurpriseVariant,
      getAdventureNote,
    } = globalThis.PoppoPaletteAdventure;

    const {
      computeScaledDimensions,
      extractDominantHexColors,
      sampleAverageHex,
    } = globalThis.PoppoPaletteImageExtract;

    const {
      exportPaletteCardImage,
    } = globalThis.PoppoPaletteCardExport;

    const {
      consumeSharedImage,
    } = globalThis.PoppoPaletteShareTarget;

    const applicationState = {
      seedHex: PALETTE_CONFIG.defaultSeedHex,
      mode: PALETTE_CONFIG.defaultMode,
      variant: PALETTE_CONFIG.defaultVariant,
      activeVariantTab: "classic",
      lastClassicVariant: PALETTE_CONFIG.defaultVariant,
      lastAdventureVariant: "adv_complement",
      surpriseVariant: DEFAULT_SURPRISE_VARIANT,
      overrides: {},
      activeExportTab: "ai",
      variants: generatePaletteVariants(PALETTE_CONFIG.defaultSeedHex, PALETTE_CONFIG.defaultMode),
      adventureVariants: generateAdventurePaletteVariants(
        PALETTE_CONFIG.defaultSeedHex,
        PALETTE_CONFIG.defaultMode,
        DEFAULT_SURPRISE_VARIANT
      ),
      currentPalette: generatePalette(
        PALETTE_CONFIG.defaultSeedHex,
        PALETTE_CONFIG.defaultMode,
        PALETTE_CONFIG.defaultVariant
      ),
      history: [],
      toastTimerId: null,
    };

    const photoExtractState = {
      rgba: null,
      width: 0,
      height: 0,
      candidates: [],
      selectedCandidateHex: "",
    };

    const domElements = {
      rootElement: document.documentElement,
      metaThemeColor: document.getElementById("meta-theme-color"),
      schemaBadge: document.getElementById("schema-badge"),
      currentPaletteName: document.getElementById("current-palette-name"),
      seedColorPicker: document.getElementById("seed-color-picker"),
      seedHexInput: document.getElementById("seed-hex-input"),
      hexValidationMessage: document.getElementById("hex-validation-message"),
      presetList: document.getElementById("preset-list"),
      photoCameraInput: document.getElementById("photo-camera-input"),
      photoLibraryInput: document.getElementById("photo-library-input"),
      photoExtractPanel: document.getElementById("photo-extract-panel"),
      photoExtractStatus: document.getElementById("photo-extract-status"),
      photoExtractCloseButton: document.getElementById("photo-extract-close-button"),
      photoCanvasStage: document.getElementById("photo-canvas-stage"),
      photoExtractCanvas: document.getElementById("photo-extract-canvas"),
      photoTapMarker: document.getElementById("photo-tap-marker"),
      photoCandidatesGrid: document.getElementById("photo-candidates-grid"),
      modeDarkButton: document.getElementById("mode-dark-button"),
      modeLightButton: document.getElementById("mode-light-button"),
      copyCssButton: document.getElementById("copy-css-button"),
      copyAiButton: document.getElementById("copy-ai-button"),
      copyJsonButton: document.getElementById("copy-json-button"),
      saveHistoryButton: document.getElementById("save-history-button"),
      sharePaletteImageButton: document.getElementById("share-palette-image-button"),
      previewTabButtons: Array.from(document.querySelectorAll(".preview-tab-button")),
      exportCodePreview: document.getElementById("export-code-preview"),
      historyCount: document.getElementById("history-count"),
      historyList: document.getElementById("history-list"),
      activeVariantLabel: document.getElementById("active-variant-label"),
      tabClassicButton: document.getElementById("tab-classic-button"),
      tabAdventureButton: document.getElementById("tab-adventure-button"),
      adventureToolbar: document.getElementById("adventure-toolbar"),
      variantGrid: document.getElementById("variant-grid"),
      adventureNoteBanner: document.getElementById("adventure-note-banner"),
      previewModeLabel: document.getElementById("preview-mode-label"),
      previewAccentAdjustNote: document.getElementById("preview-accent-adjust-note"),
      accentContrastBadge: document.getElementById("accent-contrast-badge"),
      resetAllOverridesButton: document.getElementById("reset-all-overrides-button"),
      tokenGrid: document.getElementById("token-grid"),
      toastBanner: document.getElementById("toast-banner"),
    };

    function showToast(message) {
      if (applicationState.toastTimerId !== null) {
        window.clearTimeout(applicationState.toastTimerId);
      }
      domElements.toastBanner.textContent = message;
      domElements.toastBanner.classList.add("is-visible");
      applicationState.toastTimerId = window.setTimeout(() => {
        domElements.toastBanner.classList.remove("is-visible");
        applicationState.toastTimerId = null;
      }, 2200);
    }

    async function copyTextToClipboard(textToCopy, successMessage) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(textToCopy);
          showToast(successMessage);
          return;
        }
      } catch (_clipboardApiError) {
        // Fall through to execCommand fallback below.
      }

      const fallbackTextarea = document.createElement("textarea");
      fallbackTextarea.value = textToCopy;
      fallbackTextarea.setAttribute("readonly", "");
      fallbackTextarea.style.position = "fixed";
      fallbackTextarea.style.opacity = "0";
      document.body.appendChild(fallbackTextarea);
      fallbackTextarea.select();

      try {
        document.execCommand("copy");
        showToast(successMessage);
      } catch (_fallbackCopyError) {
        showToast("コピーに失敗しました");
      } finally {
        document.body.removeChild(fallbackTextarea);
      }
    }

    function applyThemeVariables(paletteRecord) {
      const { tokens, mode } = paletteRecord;
      const rootStyle = domElements.rootElement.style;
      rootStyle.setProperty("--app-bg", tokens.bg);
      rootStyle.setProperty("--app-surface", tokens.surface);
      rootStyle.setProperty("--app-surface-hover", tokens.surfaceHover);
      rootStyle.setProperty("--app-border", tokens.border);
      rootStyle.setProperty("--app-text", tokens.text);
      rootStyle.setProperty("--app-text-muted", tokens.textMuted);
      rootStyle.setProperty("--app-accent", tokens.accent);
      rootStyle.setProperty("--app-accent-text", tokens.accentText);
      rootStyle.setProperty(
        "--app-shadow",
        mode === "light"
          ? "0 8px 24px rgba(15, 23, 42, 0.06)"
          : "0 10px 30px rgba(0, 0, 0, 0.28)"
      );
      domElements.metaThemeColor.setAttribute("content", tokens.bg);
    }

    function renderControlsState(paletteRecord) {
      domElements.currentPaletteName.textContent = paletteRecord.name;
      domElements.seedColorPicker.value = paletteRecord.seedHex;
      if (document.activeElement !== domElements.seedHexInput) {
        domElements.seedHexInput.value = paletteRecord.seedHex;
      }
      domElements.seedHexInput.setAttribute("aria-invalid", "false");
      domElements.hexValidationMessage.textContent = "";

      const isDarkMode = paletteRecord.mode === "dark";
      domElements.modeDarkButton.setAttribute("aria-pressed", String(isDarkMode));
      domElements.modeLightButton.setAttribute("aria-pressed", String(!isDarkMode));

      const presetButtons = domElements.presetList.querySelectorAll(".preset-swatch");
      presetButtons.forEach((buttonElement) => {
        const isActivePreset = buttonElement.getAttribute("data-hex") === paletteRecord.seedHex;
        buttonElement.setAttribute("aria-pressed", String(isActivePreset));
      });
    }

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

    function getVariantCardHint(variant) {
      if (typeof variant !== "string") {
        return "";
      }
      if (variant.startsWith("adv_surprise_")) {
        return "引くたびに変わる";
      }
      return Object.prototype.hasOwnProperty.call(VARIANT_CARD_HINTS, variant)
        ? VARIANT_CARD_HINTS[variant]
        : "";
    }

    function getVariantDisplayLabel(variant) {
      const definition = getPaletteVariantDefinition(variant);
      return definition && typeof definition.label === "string" ? definition.label : "";
    }

    function shouldShowAccentAdjustNote(activeVariantTab, effectiveRecord) {
      if (activeVariantTab !== "classic" || !effectiveRecord || !effectiveRecord.tokens) {
        return false;
      }
      const activeOverrides = sanitizeTokenOverrides(effectiveRecord.overrides);
      if (Object.prototype.hasOwnProperty.call(activeOverrides, "accent")) {
        return false;
      }
      const accentHex =
        typeof effectiveRecord.tokens.accent === "string"
          ? effectiveRecord.tokens.accent.toUpperCase()
          : "";
      const seedHex =
        typeof effectiveRecord.seedHex === "string"
          ? effectiveRecord.seedHex.toUpperCase()
          : "";
      return accentHex.length > 0 && seedHex.length > 0 && accentHex !== seedHex;
    }

    function rerollSurprisePalette() {
      const nextSurpriseKey = pickRandomSurpriseVariant(applicationState.surpriseVariant);
      applicationState.surpriseVariant = nextSurpriseKey;
      applicationState.lastAdventureVariant = nextSurpriseKey;
      applicationState.activeVariantTab = "adventure";
      applicationState.variant = nextSurpriseKey;
      applicationState.overrides = {};
      applicationState.adventureVariants = generateAdventurePaletteVariants(
        applicationState.seedHex,
        applicationState.mode,
        nextSurpriseKey
      );
      applySelectedPaletteAndRender();
      showToast("別のおまかせ配色を引きました");
    }

    function renderVariantGrid(activeRecords, selectedVariantKey, activeTab) {
      const isAdventureTab = activeTab === "adventure";
      domElements.activeVariantLabel.textContent = getVariantDisplayLabel(selectedVariantKey);
      domElements.tabClassicButton.setAttribute("aria-selected", String(!isAdventureTab));
      domElements.tabAdventureButton.setAttribute("aria-selected", String(isAdventureTab));
      domElements.adventureToolbar.hidden = !isAdventureTab;
      domElements.variantGrid.classList.toggle("is-adventure-grid", isAdventureTab);

      const adventureNote = isAdventureVariantKey(selectedVariantKey)
        ? getAdventureNote(selectedVariantKey, applicationState.seedHex)
        : "";
      domElements.adventureNoteBanner.textContent = adventureNote;
      domElements.adventureNoteBanner.hidden = adventureNote.length === 0;

      const fragment = document.createDocumentFragment();

      activeRecords.forEach((variantRecord) => {
        const variantDefinition = getPaletteVariantDefinition(variantRecord.variant);
        const displayLabel = getVariantDisplayLabel(variantRecord.variant);
        const cardHint = getVariantCardHint(variantRecord.variant);
        const isSelected = variantRecord.variant === selectedVariantKey;
        const isSurpriseCard = isSurpriseVariant(variantRecord.variant);

        const variantButton = document.createElement("button");
        variantButton.type = "button";
        variantButton.className = isSurpriseCard
          ? "variant-card variant-card-surprise-select"
          : "variant-card";
        variantButton.setAttribute("data-variant", variantDefinition.key);
        variantButton.setAttribute("aria-pressed", String(isSelected));
        variantButton.setAttribute(
          "aria-label",
          cardHint ? `配色バリエーション ${displayLabel}（${cardHint}）` : `配色バリエーション ${displayLabel}`
        );

        const miniPreview = document.createElement("span");
        miniPreview.className = "variant-mini-preview";
        miniPreview.setAttribute("aria-hidden", "true");
        miniPreview.style.setProperty("--thumb-bg", variantRecord.tokens.bg);
        miniPreview.style.setProperty("--thumb-surface", variantRecord.tokens.surface);
        miniPreview.style.setProperty("--thumb-border", variantRecord.tokens.border);
        miniPreview.style.setProperty("--thumb-text", variantRecord.tokens.text);
        miniPreview.style.setProperty("--thumb-text-muted", variantRecord.tokens.textMuted);
        miniPreview.style.setProperty("--thumb-accent", variantRecord.tokens.accent);
        miniPreview.style.setProperty("--thumb-accent-text", variantRecord.tokens.accentText);

        const miniSurface = document.createElement("span");
        miniSurface.className = "variant-mini-surface";

        const miniLines = document.createElement("span");
        miniLines.className = "variant-mini-lines";

        const primaryLine = document.createElement("span");
        primaryLine.className = "variant-mini-line is-primary";

        const mutedLine = document.createElement("span");
        mutedLine.className = "variant-mini-line is-muted";

        miniLines.appendChild(primaryLine);
        miniLines.appendChild(mutedLine);

        const miniButton = document.createElement("span");
        miniButton.className = "variant-mini-button";

        const miniButtonInk = document.createElement("span");
        miniButtonInk.className = "variant-mini-button-ink";
        miniButton.appendChild(miniButtonInk);

        miniSurface.appendChild(miniLines);
        miniSurface.appendChild(miniButton);
        miniPreview.appendChild(miniSurface);

        const labelElement = document.createElement("span");
        labelElement.className = "variant-label";
        labelElement.textContent = displayLabel;

        const keyElement = document.createElement("span");
        keyElement.className = "variant-key";
        keyElement.textContent = cardHint;

        variantButton.appendChild(miniPreview);
        variantButton.appendChild(labelElement);
        variantButton.appendChild(keyElement);

        if (isSurpriseCard) {
          const surpriseSlot = document.createElement("div");
          surpriseSlot.className = isSelected
            ? "variant-card-slot is-surprise-slot is-selected"
            : "variant-card-slot is-surprise-slot";

          const rerollButton = document.createElement("button");
          rerollButton.type = "button";
          rerollButton.className = "variant-reroll-button";
          rerollButton.setAttribute("data-action", "reroll-surprise");
          rerollButton.setAttribute("aria-label", "別のおまかせ配色を引き直す");
          rerollButton.textContent = "↻ 引き直す";
          rerollButton.addEventListener("click", (clickEvent) => {
            clickEvent.stopPropagation();
            rerollSurprisePalette();
          });

          surpriseSlot.appendChild(variantButton);
          surpriseSlot.appendChild(rerollButton);
          fragment.appendChild(surpriseSlot);
        } else {
          fragment.appendChild(variantButton);
        }
      });

      domElements.variantGrid.replaceChildren(fragment);
    }

    function renderLivePreview(paletteRecord, activeVariantTab = applicationState.activeVariantTab) {
      const accentContrastRatio = getContrastRatio(
        paletteRecord.tokens.accentText,
        paletteRecord.tokens.accent
      );
      const textBgContrastRatio = getContrastRatio(
        paletteRecord.tokens.text,
        paletteRecord.tokens.bg
      );
      const isBelowAa = accentContrastRatio < PALETTE_CONFIG.wcagLuminance.minimumAccentContrast;
      const wcagGrade =
        accentContrastRatio >= 7 ? "AAA" : accentContrastRatio >= 4.5 ? "AA" : "AA未満";

      domElements.previewModeLabel.textContent = `${paletteRecord.mode} / ${getVariantDisplayLabel(paletteRecord.variant)} / ${paletteRecord.seedHex}`;
      domElements.previewAccentAdjustNote.hidden = !shouldShowAccentAdjustNote(
        activeVariantTab,
        paletteRecord
      );
      domElements.accentContrastBadge.textContent = `Contrast ${accentContrastRatio.toFixed(1)}:1 (${wcagGrade})`;
      domElements.accentContrastBadge.classList.toggle("is-contrast-warning", isBelowAa);
      domElements.accentContrastBadge.setAttribute(
        "title",
        `accentText/accent: ${accentContrastRatio.toFixed(1)}:1 | text/bg: ${textBgContrastRatio.toFixed(1)}:1`
      );
    }

    function ensureTokenGridStructure() {
      if (domElements.tokenGrid.children.length === PALETTE_CONFIG.tokenDefinitions.length) {
        return;
      }

      const fragment = document.createDocumentFragment();

      PALETTE_CONFIG.tokenDefinitions.forEach((definition) => {
        const tokenCard = document.createElement("div");
        tokenCard.className = "token-card";
        tokenCard.setAttribute("data-token-key", definition.key);

        const pickerLabel = document.createElement("label");
        pickerLabel.className = "token-picker-label";
        pickerLabel.setAttribute("title", `${definition.key} (${definition.description}) の色を微調整`);

        const pickerInput = document.createElement("input");
        pickerInput.type = "color";
        pickerInput.className = "token-color-input";
        pickerInput.setAttribute("data-token-picker-key", definition.key);
        pickerInput.setAttribute(
          "aria-label",
          `${definition.key} (${definition.description}) の色を編集`
        );
        pickerLabel.appendChild(pickerInput);

        const metaContainer = document.createElement("div");
        metaContainer.className = "token-meta";

        const keyRow = document.createElement("div");
        keyRow.className = "token-key-row";

        const keyElement = document.createElement("span");
        keyElement.className = "token-key";
        keyElement.textContent = definition.key;

        const editedBadge = document.createElement("span");
        editedBadge.className = "token-edited-badge";
        editedBadge.textContent = "調整済";
        editedBadge.hidden = true;

        keyRow.appendChild(keyElement);
        keyRow.appendChild(editedBadge);

        const descriptionElement = document.createElement("span");
        descriptionElement.className = "token-description";
        descriptionElement.textContent = definition.description;

        metaContainer.appendChild(keyRow);
        metaContainer.appendChild(descriptionElement);

        const actionsContainer = document.createElement("div");
        actionsContainer.className = "token-actions";

        const copyButton = document.createElement("button");
        copyButton.type = "button";
        copyButton.className = "token-copy-button";
        copyButton.setAttribute("data-token-copy-key", definition.key);

        const resetButton = document.createElement("button");
        resetButton.type = "button";
        resetButton.className = "token-reset-button";
        resetButton.setAttribute("data-token-reset-key", definition.key);
        resetButton.setAttribute("aria-label", `${definition.key} の微調整を元に戻す`);
        resetButton.textContent = "戻す";
        resetButton.hidden = true;

        actionsContainer.appendChild(copyButton);
        actionsContainer.appendChild(resetButton);

        tokenCard.appendChild(pickerLabel);
        tokenCard.appendChild(metaContainer);
        tokenCard.appendChild(actionsContainer);
        fragment.appendChild(tokenCard);
      });

      domElements.tokenGrid.replaceChildren(fragment);
    }

    function renderTokenGrid(paletteRecord) {
      ensureTokenGridStructure();
      const activeOverrides = sanitizeTokenOverrides(paletteRecord.overrides);
      const hasAnyOverrides = Object.keys(activeOverrides).length > 0;
      domElements.resetAllOverridesButton.disabled = !hasAnyOverrides;

      PALETTE_CONFIG.tokenDefinitions.forEach((definition) => {
        const hexValue = paletteRecord.tokens[definition.key];
        const isOverridden = Object.prototype.hasOwnProperty.call(activeOverrides, definition.key);
        const tokenCard = domElements.tokenGrid.querySelector(
          `.token-card[data-token-key="${definition.key}"]`
        );
        if (!tokenCard) {
          return;
        }

        tokenCard.classList.toggle("is-customized", isOverridden);

        const pickerLabel = tokenCard.querySelector(".token-picker-label");
        if (pickerLabel) {
          pickerLabel.style.backgroundColor = hexValue;
        }

        const pickerInput = tokenCard.querySelector(".token-color-input");
        if (pickerInput && pickerInput.value.toUpperCase() !== hexValue) {
          pickerInput.value = hexValue;
        }

        const editedBadge = tokenCard.querySelector(".token-edited-badge");
        if (editedBadge) {
          editedBadge.hidden = !isOverridden;
        }

        const copyButton = tokenCard.querySelector(".token-copy-button");
        if (copyButton) {
          copyButton.textContent = hexValue;
          copyButton.setAttribute("data-token-copy-hex", hexValue);
          copyButton.setAttribute(
            "aria-label",
            `${definition.key} (${definition.description}) ${hexValue} をコピー`
          );
        }

        const resetButton = tokenCard.querySelector(".token-reset-button");
        if (resetButton) {
          resetButton.hidden = !isOverridden;
        }
      });
    }

    function renderExportPreview(paletteRecord) {
      let formattedOutput = "";
      if (applicationState.activeExportTab === "css") {
        formattedOutput = formatCssVariables(paletteRecord);
      } else if (applicationState.activeExportTab === "json") {
        formattedOutput = formatPaletteJson(paletteRecord);
      } else {
        formattedOutput = formatAiPrompt(paletteRecord);
      }
      domElements.exportCodePreview.textContent = formattedOutput;

      domElements.previewTabButtons.forEach((tabButton) => {
        const isSelected =
          tabButton.getAttribute("data-format") === applicationState.activeExportTab;
        tabButton.setAttribute("aria-selected", String(isSelected));
      });
    }

    function formatShortTimestamp(isoTimestamp) {
      if (typeof isoTimestamp !== "string" || isoTimestamp.length < 16) {
        return "";
      }
      return `${isoTimestamp.slice(5, 10)} ${isoTimestamp.slice(11, 16)}`;
    }

    function renderHistoryList() {
      const historyRecords = applicationState.history;
      domElements.historyCount.textContent = `${historyRecords.length}件`;

      if (historyRecords.length === 0) {
        const emptyElement = document.createElement("li");
        emptyElement.className = "history-empty";
        emptyElement.textContent = "まだ履歴がありません。「履歴に保存」で現在の配色を記録できます。";
        domElements.historyList.replaceChildren(emptyElement);
        return;
      }

      const fragment = document.createDocumentFragment();

      historyRecords.forEach((record) => {
        const normalizedVariant = normalizePaletteVariant(record.variant);
        const listItem = document.createElement("li");
        listItem.className = "history-item";

        const restoreButton = document.createElement("button");
        restoreButton.type = "button";
        restoreButton.className = "history-restore-button";
        restoreButton.setAttribute("data-restore-id", record.id);
        restoreButton.setAttribute("aria-label", `${record.name} を復元`);

        const swatchStrip = document.createElement("span");
        swatchStrip.className = "history-swatch-strip";
        swatchStrip.setAttribute("aria-hidden", "true");

        const stripColors = [
          record.tokens.bg,
          record.tokens.surface,
          record.tokens.accent,
          record.tokens.text,
        ];
        stripColors.forEach((chipHex) => {
          const chipElement = document.createElement("span");
          chipElement.style.backgroundColor = chipHex;
          swatchStrip.appendChild(chipElement);
        });

        const infoContainer = document.createElement("span");
        infoContainer.className = "history-info";

        const nameElement = document.createElement("span");
        nameElement.className = "history-name";
        nameElement.textContent = record.name;

        const metaElement = document.createElement("span");
        metaElement.className = "history-submeta";
        metaElement.textContent = `${record.mode} · ${getVariantDisplayLabel(normalizedVariant)} · ${formatShortTimestamp(record.createdAt)}`;

        infoContainer.appendChild(nameElement);
        infoContainer.appendChild(metaElement);

        restoreButton.appendChild(swatchStrip);
        restoreButton.appendChild(infoContainer);

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "history-delete-button";
        deleteButton.setAttribute("data-delete-id", record.id);
        deleteButton.setAttribute("aria-label", `${record.name} を履歴から削除`);
        deleteButton.textContent = "×";

        listItem.appendChild(restoreButton);
        listItem.appendChild(deleteButton);
        fragment.appendChild(listItem);
      });

      domElements.historyList.replaceChildren(fragment);
    }

    function renderQuickPresets() {
      const fragment = document.createDocumentFragment();
      PALETTE_CONFIG.quickPresets.forEach((preset) => {
        const presetButton = document.createElement("button");
        presetButton.type = "button";
        presetButton.className = "preset-swatch";
        presetButton.style.backgroundColor = preset.hex;
        presetButton.setAttribute("data-hex", preset.hex);
        presetButton.setAttribute("title", `${preset.label} (${preset.hex})`);
        presetButton.setAttribute("aria-label", `プリセット ${preset.label} ${preset.hex}`);
        presetButton.setAttribute(
          "aria-pressed",
          String(preset.hex === applicationState.seedHex)
        );
        fragment.appendChild(presetButton);
      });
      domElements.presetList.replaceChildren(fragment);
    }

    function applySelectedPaletteAndRender() {
      const isAdventure = isAdventureVariantKey(applicationState.variant);
      applicationState.activeVariantTab = isAdventure ? "adventure" : "classic";
      const activeList = isAdventure
        ? applicationState.adventureVariants
        : applicationState.variants;
      const baseRecord =
        activeList.find((entry) => entry.variant === applicationState.variant) ||
        generatePalette(applicationState.seedHex, applicationState.mode, applicationState.variant);
      const effectiveRecord = applyTokenOverrides(baseRecord, applicationState.overrides);
      applicationState.overrides = effectiveRecord.overrides;
      applicationState.currentPalette = effectiveRecord;

      applyThemeVariables(effectiveRecord);
      renderControlsState(effectiveRecord);
      renderVariantGrid(activeList, applicationState.variant, applicationState.activeVariantTab);
      renderLivePreview(effectiveRecord, applicationState.activeVariantTab);
      renderTokenGrid(effectiveRecord);
      renderExportPreview(effectiveRecord);
    }

    function updatePaletteAndRender(nextSeedHex, nextMode, nextVariant, nextOverrides) {
      applicationState.seedHex = nextSeedHex;
      applicationState.mode = nextMode;
      const resolvedVariant = normalizePaletteVariant(
        nextVariant !== undefined ? nextVariant : applicationState.variant
      );
      applicationState.variant = resolvedVariant;
      if (isAdventureVariantKey(resolvedVariant)) {
        applicationState.activeVariantTab = "adventure";
        applicationState.lastAdventureVariant = resolvedVariant;
        if (isSurpriseVariant(resolvedVariant)) {
          applicationState.surpriseVariant = resolvedVariant;
        }
      } else {
        applicationState.activeVariantTab = "classic";
        applicationState.lastClassicVariant = resolvedVariant;
      }
      applicationState.overrides =
        nextOverrides !== undefined ? sanitizeTokenOverrides(nextOverrides) : {};
      applicationState.variants = generatePaletteVariants(nextSeedHex, nextMode);
      applicationState.adventureVariants = generateAdventurePaletteVariants(
        nextSeedHex,
        nextMode,
        applicationState.surpriseVariant
      );
      applySelectedPaletteAndRender();
    }

    function renderPhotoCandidates(candidates, selectedHex) {
      const fragment = document.createDocumentFragment();
      candidates.forEach((candidateHex) => {
        const chipButton = document.createElement("button");
        chipButton.type = "button";
        chipButton.className = "photo-candidate-chip";
        chipButton.setAttribute("data-photo-hex", candidateHex);
        chipButton.setAttribute("aria-pressed", String(candidateHex === selectedHex));
        chipButton.setAttribute("aria-label", `写真から抽出した候補色 ${candidateHex} を基準色に適用`);

        const swatchElement = document.createElement("span");
        swatchElement.className = "photo-candidate-swatch";
        swatchElement.style.backgroundColor = candidateHex;
        swatchElement.setAttribute("aria-hidden", "true");

        const hexElement = document.createElement("span");
        hexElement.className = "photo-candidate-hex";
        hexElement.textContent = candidateHex;

        chipButton.appendChild(swatchElement);
        chipButton.appendChild(hexElement);
        fragment.appendChild(chipButton);
      });
      domElements.photoCandidatesGrid.replaceChildren(fragment);
    }

    function showPhotoLoadError() {
      photoExtractState.rgba = null;
      photoExtractState.width = 0;
      photoExtractState.height = 0;
      photoExtractState.candidates = [];
      photoExtractState.selectedCandidateHex = "";
      domElements.photoExtractCanvas.width = 0;
      domElements.photoExtractCanvas.height = 0;
      domElements.photoCanvasStage.hidden = true;
      domElements.photoTapMarker.hidden = true;
      domElements.photoCandidatesGrid.replaceChildren();
      domElements.photoExtractStatus.textContent =
        "この画像は読み込めませんでした。JPEGかPNGで試してください";
      domElements.photoExtractPanel.hidden = false;
    }

    function closePhotoExtractPanel() {
      photoExtractState.rgba = null;
      photoExtractState.width = 0;
      photoExtractState.height = 0;
      photoExtractState.candidates = [];
      photoExtractState.selectedCandidateHex = "";
      domElements.photoExtractCanvas.width = 0;
      domElements.photoExtractCanvas.height = 0;
      domElements.photoTapMarker.hidden = true;
      domElements.photoCanvasStage.hidden = false;
      domElements.photoExtractStatus.textContent = "";
      domElements.photoCandidatesGrid.replaceChildren();
      domElements.photoExtractPanel.hidden = true;
    }

    function loadPhotoFromFile(selectedFile, options) {
      if (!selectedFile) {
        return;
      }

      const onSuccess = options && typeof options.onSuccess === "function" ? options.onSuccess : null;
      const onError = options && typeof options.onError === "function" ? options.onError : null;
      const objectUrl = URL.createObjectURL(selectedFile);
      const imageElement = new Image();

      imageElement.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const scaled = computeScaledDimensions(
          imageElement.naturalWidth,
          imageElement.naturalHeight,
          560
        );
        if (scaled.width <= 0 || scaled.height <= 0) {
          showPhotoLoadError();
          if (onError) onError();
          return;
        }

        const canvas = domElements.photoExtractCanvas;
        canvas.width = scaled.width;
        canvas.height = scaled.height;
        const context =
          canvas.getContext("2d", { willReadFrequently: true }) || canvas.getContext("2d");
        if (!context) {
          showPhotoLoadError();
          if (onError) onError();
          return;
        }

        let imageData;
        try {
          context.clearRect(0, 0, scaled.width, scaled.height);
          context.drawImage(imageElement, 0, 0, scaled.width, scaled.height);
          imageData = context.getImageData(0, 0, scaled.width, scaled.height);
        } catch (_canvasError) {
          showPhotoLoadError();
          if (onError) onError();
          return;
        }

        const candidates = extractDominantHexColors(
          imageData.data,
          scaled.width,
          scaled.height,
          { maxColors: 5 }
        );

        photoExtractState.rgba = imageData.data;
        photoExtractState.width = scaled.width;
        photoExtractState.height = scaled.height;
        photoExtractState.candidates = candidates;

        domElements.photoExtractPanel.hidden = false;
        domElements.photoCanvasStage.hidden = false;
        domElements.photoTapMarker.hidden = true;

        if (candidates.length > 0) {
          const initialHex = candidates[0];
          photoExtractState.selectedCandidateHex = initialHex;
          renderPhotoCandidates(candidates, initialHex);
          domElements.photoExtractStatus.textContent = `候補を${candidates.length}色出しました。写真をタップしても拾えます`;
          domElements.seedHexInput.value = initialHex;
          updatePaletteAndRender(initialHex, applicationState.mode, applicationState.variant, {});
        } else {
          photoExtractState.selectedCandidateHex = "";
          renderPhotoCandidates([], "");
          domElements.photoExtractStatus.textContent =
            "色を抽出できませんでした。写真をタップするか別の画像を試してください";
        }
        if (onSuccess) onSuccess(candidates);
      };

      imageElement.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        showPhotoLoadError();
        if (onError) onError();
      };

      imageElement.src = objectUrl;
    }

    function handlePhotoFileSelected(inputElement) {
      const selectedFile = inputElement.files && inputElement.files[0];
      inputElement.value = "";
      if (!selectedFile) {
        return;
      }
      loadPhotoFromFile(selectedFile);
    }

    function handlePhotoCanvasClick(clickEvent) {
      if (
        !photoExtractState.rgba ||
        photoExtractState.width <= 0 ||
        photoExtractState.height <= 0
      ) {
        return;
      }

      const canvasRect = domElements.photoExtractCanvas.getBoundingClientRect();
      if (canvasRect.width <= 0 || canvasRect.height <= 0) {
        return;
      }

      const relativeX = (clickEvent.clientX - canvasRect.left) / canvasRect.width;
      const relativeY = (clickEvent.clientY - canvasRect.top) / canvasRect.height;
      const canvasX = Math.max(
        0,
        Math.min(photoExtractState.width - 1, Math.floor(relativeX * photoExtractState.width))
      );
      const canvasY = Math.max(
        0,
        Math.min(photoExtractState.height - 1, Math.floor(relativeY * photoExtractState.height))
      );

      const sampledHex = sampleAverageHex(
        photoExtractState.rgba,
        photoExtractState.width,
        photoExtractState.height,
        canvasX,
        canvasY,
        3
      );
      if (!sampledHex) {
        return;
      }

      photoExtractState.selectedCandidateHex = "";
      renderPhotoCandidates(photoExtractState.candidates, "");
      domElements.photoTapMarker.style.left = `${((canvasX + 0.5) / photoExtractState.width) * 100}%`;
      domElements.photoTapMarker.style.top = `${((canvasY + 0.5) / photoExtractState.height) * 100}%`;
      domElements.photoTapMarker.style.backgroundColor = sampledHex;
      domElements.photoTapMarker.hidden = false;
      domElements.photoExtractStatus.textContent = `写真から ${sampledHex} を拾いました。別の場所もタップできます`;
      domElements.seedHexInput.value = sampledHex;
      updatePaletteAndRender(sampledHex, applicationState.mode, applicationState.variant, {});
    }

    function bindEvents() {
      domElements.seedColorPicker.addEventListener("input", (inputEvent) => {
        const normalizedHex = normalizeHexColor(inputEvent.target.value);
        if (normalizedHex) {
          domElements.seedHexInput.value = normalizedHex;
          updatePaletteAndRender(normalizedHex, applicationState.mode, applicationState.variant, {});
        }
      });

      domElements.seedHexInput.addEventListener("input", (inputEvent) => {
        const rawInputValue = inputEvent.target.value.trim();
        const normalizedHex = normalizeHexColor(rawInputValue);
        if (normalizedHex) {
          updatePaletteAndRender(normalizedHex, applicationState.mode, applicationState.variant, {});
        } else {
          domElements.seedHexInput.setAttribute("aria-invalid", "true");
          domElements.hexValidationMessage.textContent = "#RRGGBB 形式（6桁の16進数）で入力してください";
        }
      });

      domElements.seedHexInput.addEventListener("blur", () => {
        const normalizedHex = normalizeHexColor(domElements.seedHexInput.value);
        if (normalizedHex) {
          domElements.seedHexInput.value = normalizedHex;
          domElements.seedHexInput.setAttribute("aria-invalid", "false");
          domElements.hexValidationMessage.textContent = "";
        } else {
          domElements.seedHexInput.value = applicationState.seedHex;
          domElements.seedHexInput.setAttribute("aria-invalid", "false");
          domElements.hexValidationMessage.textContent = "";
        }
      });

      domElements.presetList.addEventListener("click", (clickEvent) => {
        const clickedButton = clickEvent.target.closest(".preset-swatch");
        if (!clickedButton) {
          return;
        }
        const presetHex = normalizeHexColor(clickedButton.getAttribute("data-hex") || "");
        if (presetHex) {
          domElements.seedHexInput.value = presetHex;
          updatePaletteAndRender(presetHex, applicationState.mode, applicationState.variant, {});
        }
      });

      [domElements.photoCameraInput, domElements.photoLibraryInput].forEach((fileInput) => {
        fileInput.addEventListener("change", () => {
          handlePhotoFileSelected(fileInput);
        });
      });

      domElements.photoExtractCloseButton.addEventListener("click", () => {
        closePhotoExtractPanel();
      });

      domElements.photoExtractCanvas.addEventListener("click", (clickEvent) => {
        handlePhotoCanvasClick(clickEvent);
      });

      domElements.photoCandidatesGrid.addEventListener("click", (clickEvent) => {
        const candidateChip = clickEvent.target.closest(".photo-candidate-chip");
        if (!candidateChip) {
          return;
        }
        const candidateHex = normalizeHexColor(candidateChip.getAttribute("data-photo-hex") || "");
        if (!candidateHex) {
          return;
        }
        photoExtractState.selectedCandidateHex = candidateHex;
        domElements.photoTapMarker.hidden = true;
        renderPhotoCandidates(photoExtractState.candidates, candidateHex);
        domElements.seedHexInput.value = candidateHex;
        updatePaletteAndRender(candidateHex, applicationState.mode, applicationState.variant, {});
      });

      [domElements.modeDarkButton, domElements.modeLightButton].forEach((modeButton) => {
        modeButton.addEventListener("click", () => {
          const targetMode = normalizePaletteMode(modeButton.getAttribute("data-mode") || "dark");
          if (targetMode !== applicationState.mode) {
            updatePaletteAndRender(applicationState.seedHex, targetMode, applicationState.variant, {});
          }
        });
      });

      [domElements.tabClassicButton, domElements.tabAdventureButton].forEach((tabButton) => {
        tabButton.addEventListener("click", () => {
          const targetTab = tabButton.getAttribute("data-variant-tab");
          if (!targetTab || targetTab === applicationState.activeVariantTab) {
            return;
          }
          applicationState.activeVariantTab = targetTab;
          applicationState.overrides = {};
          applicationState.variant =
            targetTab === "adventure"
              ? applicationState.lastAdventureVariant
              : applicationState.lastClassicVariant;
          applySelectedPaletteAndRender();
        });
      });

      domElements.variantGrid.addEventListener("click", (clickEvent) => {
        if (clickEvent.target.closest(".variant-reroll-button")) {
          return;
        }
        const variantCard = clickEvent.target.closest(".variant-card");
        if (!variantCard) {
          return;
        }
        const targetVariant = normalizePaletteVariant(variantCard.getAttribute("data-variant"));
        if (targetVariant !== applicationState.variant || hasTokenOverrides(applicationState.overrides)) {
          applicationState.variant = targetVariant;
          if (isAdventureVariantKey(targetVariant)) {
            applicationState.lastAdventureVariant = targetVariant;
            if (isSurpriseVariant(targetVariant)) {
              applicationState.surpriseVariant = targetVariant;
            }
          } else {
            applicationState.lastClassicVariant = targetVariant;
          }
          applicationState.overrides = {};
          applySelectedPaletteAndRender();
        }
      });

      domElements.tokenGrid.addEventListener("input", (inputEvent) => {
        const pickerInput = inputEvent.target.closest(".token-color-input");
        if (!pickerInput) {
          return;
        }
        const tokenKey = pickerInput.getAttribute("data-token-picker-key");
        const normalizedHex = normalizeHexColor(pickerInput.value);
        if (tokenKey && normalizedHex) {
          applicationState.overrides = {
            ...applicationState.overrides,
            [tokenKey]: normalizedHex,
          };
          applySelectedPaletteAndRender();
        }
      });

      domElements.tokenGrid.addEventListener("click", (clickEvent) => {
        const resetButton = clickEvent.target.closest(".token-reset-button");
        if (resetButton) {
          const resetKey = resetButton.getAttribute("data-token-reset-key");
          if (resetKey && Object.prototype.hasOwnProperty.call(applicationState.overrides, resetKey)) {
            const nextOverrides = { ...applicationState.overrides };
            delete nextOverrides[resetKey];
            applicationState.overrides = nextOverrides;
            applySelectedPaletteAndRender();
            showToast(`${resetKey} を自動生成値に戻しました`);
          }
          return;
        }

        const copyButton = clickEvent.target.closest(".token-copy-button");
        if (copyButton) {
          const tokenKey = copyButton.getAttribute("data-token-copy-key");
          const tokenHex = copyButton.getAttribute("data-token-copy-hex");
          if (tokenKey && tokenHex) {
            copyTextToClipboard(tokenHex, `${tokenHex} (${tokenKey}) をコピーしました`);
          }
        }
      });

      domElements.resetAllOverridesButton.addEventListener("click", () => {
        if (!hasTokenOverrides(applicationState.overrides)) {
          return;
        }
        applicationState.overrides = {};
        applySelectedPaletteAndRender();
        showToast("微調整をすべてリセットしました");
      });

      domElements.copyCssButton.addEventListener("click", () => {
        const cssText = formatCssVariables(applicationState.currentPalette);
        copyTextToClipboard(cssText, "CSS変数をコピーしました");
      });

      domElements.copyAiButton.addEventListener("click", () => {
        const aiText = formatAiPrompt(applicationState.currentPalette);
        copyTextToClipboard(aiText, "AI指示用テキストをコピーしました");
      });

      domElements.copyJsonButton.addEventListener("click", () => {
        const jsonText = formatPaletteJson(applicationState.currentPalette);
        copyTextToClipboard(jsonText, "JSONデータをコピーしました");
      });

      domElements.previewTabButtons.forEach((tabButton) => {
        tabButton.addEventListener("click", () => {
          const selectedFormat = tabButton.getAttribute("data-format");
          if (selectedFormat) {
            applicationState.activeExportTab = selectedFormat;
            renderExportPreview(applicationState.currentPalette);
          }
        });
      });

      domElements.saveHistoryButton.addEventListener("click", () => {
        const baseFreshRecord = generatePalette(
          applicationState.seedHex,
          applicationState.mode,
          applicationState.variant
        );
        const freshRecord = applyTokenOverrides(baseFreshRecord, applicationState.overrides);
        applicationState.currentPalette = freshRecord;
        const saveResult = appendPaletteToHistory(freshRecord);
        applicationState.history = saveResult.history;
        renderHistoryList();
        renderExportPreview(applicationState.currentPalette);

        if (saveResult.saved) {
          showToast(`${freshRecord.name} を履歴に保存しました`);
        } else if (saveResult.reason === "duplicate") {
          showToast("直前の履歴と同じ配色のため保存をスキップしました");
        } else {
          showToast("履歴の保存に失敗しました（ストレージ容量を確認してください）");
        }
      });

      domElements.sharePaletteImageButton.addEventListener("click", async () => {
        const button = domElements.sharePaletteImageButton;
        if (button.disabled) {
          return;
        }
        button.disabled = true;
        try {
          const currentRecord = applicationState.currentPalette;
          const displayLabel = getVariantDisplayLabel(currentRecord.variant);
          const result = await exportPaletteCardImage(currentRecord, displayLabel);
          if (result.status === "shared") {
            showToast("パレット画像を共有しました");
          } else if (result.status === "downloaded") {
            showToast("パレット画像を保存しました");
          } else if (result.status !== "cancelled") {
            showToast("パレット画像の作成に失敗しました");
          }
        } catch (_exportError) {
          showToast("パレット画像の作成に失敗しました");
        } finally {
          button.disabled = false;
        }
      });

      domElements.historyList.addEventListener("click", (clickEvent) => {
        const deleteButton = clickEvent.target.closest(".history-delete-button");
        if (deleteButton) {
          const deleteId = deleteButton.getAttribute("data-delete-id");
          if (deleteId) {
            applicationState.history = deletePaletteFromHistory(deleteId);
            renderHistoryList();
            showToast("履歴を削除しました");
          }
          return;
        }

        const restoreButton = clickEvent.target.closest(".history-restore-button");
        if (restoreButton) {
          const restoreId = restoreButton.getAttribute("data-restore-id");
          const matchedRecord = applicationState.history.find((record) => record.id === restoreId);
          if (matchedRecord) {
            const restoredVariant = normalizePaletteVariant(matchedRecord.variant);
            const restoredOverrides = sanitizeTokenOverrides(matchedRecord.overrides);
            domElements.seedHexInput.value = matchedRecord.seedHex;
            updatePaletteAndRender(
              matchedRecord.seedHex,
              matchedRecord.mode,
              restoredVariant,
              restoredOverrides
            );
            showToast(`${matchedRecord.name} を復元しました`);
          }
        }
      });
    }

    function registerServiceWorker() {
      if ("serviceWorker" in navigator) {
        window.addEventListener("load", () => {
          navigator.serviceWorker.register("./sw.js").catch(() => {
            // Service Worker registration is skipped when served via file:// protocol.
          });
        });
      }
    }

    async function handleIncomingSharedImage() {
      try {
        const result = await consumeSharedImage();
        if (result.status === "received" && result.file) {
          loadPhotoFromFile(result.file, {
            onSuccess: () => showToast("共有された画像から色を抽出しました"),
            onError: () => showToast("共有された画像を読み込めませんでした"),
          });
        } else if (result.status === "invalid" || result.status === "error") {
          showToast("共有された画像を読み込めませんでした");
        }
      } catch (_shareReceiveError) {
        showToast("共有された画像を読み込めませんでした");
      }
    }

    function initializeApplication() {
      domElements.schemaBadge.textContent = `schema v${PALETTE_CONFIG.schemaVersion}`;
      renderQuickPresets();
      applicationState.history = loadPaletteHistory();
      renderHistoryList();
      updatePaletteAndRender(
        applicationState.seedHex,
        applicationState.mode,
        applicationState.variant,
        applicationState.overrides
      );
      bindEvents();
      registerServiceWorker();
      handleIncomingSharedImage();
    }

    initializeApplication();
