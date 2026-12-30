/**
 * @file app-ui.js
 * @layer LAYER 4 (UI & EVENTS)
 * @responsibility 状態管理・描画統括・起動制御・クリップボード/共有受信のオーケストレーション（写真抽出UIは app-photo-ui.js、バリエーション/プレビューは app-variant-view.js、トークン/出力/履歴は app-detail-view.js、DOMイベント配線は app-events.js へ委譲）
 * @inputs 状態変更コールバック、共有画像Blob、PoppoPaletteCore / PoppoPaletteAdventure / PoppoPaletteStorage / PoppoPaletteImageExtract / PoppoPaletteCardExport / PoppoPaletteShareTarget / PoppoPalettePhotoUi / PoppoPaletteVariantView / PoppoPaletteDetailView / PoppoPaletteEvents
 * @outputs DOM更新統括、CSSカスタムプロパティ反映、クリップボードコピー、起動シーケンス実行
 * @dependencies ./palette-oklch.js, ./palette-adventure.js, ./palette-core.js, ./palette-storage.js, ./palette-image-extract.js, ./palette-card-export.js, ./palette-share-target.js, ./app-photo-ui.js, ./app-variant-view.js, ./app-detail-view.js, ./app-events.js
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
      exportPaletteCardImage,
    } = globalThis.PoppoPaletteCardExport;

    const {
      consumeSharedImage,
    } = globalThis.PoppoPaletteShareTarget;

    const {
      createPhotoExtractController,
    } = globalThis.PoppoPalettePhotoUi;

    const { getVariantDisplayLabel, renderVariantGrid: renderVariantGridView, renderLivePreview: renderLivePreviewView } = globalThis.PoppoPaletteVariantView;
    const { renderTokenGrid: renderTokenGridView, renderExportPreview: renderExportPreviewView, renderHistoryList: renderHistoryListView } = globalThis.PoppoPaletteDetailView;
    const { bindAppEvents } = globalThis.PoppoPaletteEvents;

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

    function renderTokenGrid(paletteRecord) {
      renderTokenGridView({
        ...domElements, tokenMetaList: PALETTE_CONFIG.tokenDefinitions, paletteRecord,
        overrides: paletteRecord.overrides, sanitizeTokenOverrides,
      });
    }

    function renderExportPreview(paletteRecord) {
      renderExportPreviewView({
        ...domElements, paletteRecord, activeExportTab: applicationState.activeExportTab,
        formatCssVariables, formatAiPrompt, formatPaletteJson,
      });
    }

    function renderHistoryList() {
      renderHistoryListView({
        ...domElements, history: applicationState.history,
        getVariantDisplayLabel, normalizePaletteVariant,
      });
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
      renderVariantGridView({
        ...domElements, variants: activeList, activeVariant: applicationState.variant, activeTab: applicationState.activeVariantTab,
        seedHex: applicationState.seedHex, isSurpriseVariant, getAdventureNote, onRerollSurprise: rerollSurprisePalette,
      });
      renderLivePreviewView({
        ...domElements, paletteRecord: effectiveRecord, activeTab: applicationState.activeVariantTab, overrides: effectiveRecord.overrides,
        getContrastRatio, minimumAccentContrast: PALETTE_CONFIG.wcagLuminance.minimumAccentContrast,
      });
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

    const photoExtractController = createPhotoExtractController({
      elements: {
        photoCameraInput: domElements.photoCameraInput,
        photoLibraryInput: domElements.photoLibraryInput,
        photoExtractPanel: domElements.photoExtractPanel,
        photoExtractStatus: domElements.photoExtractStatus,
        photoExtractCloseButton: domElements.photoExtractCloseButton,
        photoCanvasStage: domElements.photoCanvasStage,
        photoExtractCanvas: domElements.photoExtractCanvas,
        photoTapMarker: domElements.photoTapMarker,
        photoCandidatesGrid: domElements.photoCandidatesGrid,
      },
      imageExtract: globalThis.PoppoPaletteImageExtract,
      onSelectSeedHex: (selectedHex) => {
        const normalizedHex = normalizeHexColor(selectedHex);
        if (normalizedHex) {
          domElements.seedHexInput.value = normalizedHex;
          updatePaletteAndRender(normalizedHex, applicationState.mode, applicationState.variant, {});
        }
      },
    });

    function bindEvents() {
      bindAppEvents({
        domElements,
        state: applicationState,
        photoExtractController,
        actions: {
          updatePaletteAndRender, applySelectedPaletteAndRender, renderExportPreview,
          renderHistoryList, copyTextToClipboard, showToast,
        },
        core: {
          normalizeHexColor, normalizePaletteMode, normalizePaletteVariant, isAdventureVariantKey,
          hasTokenOverrides, sanitizeTokenOverrides, generatePalette, applyTokenOverrides,
        },
        adventure: { isSurpriseVariant },
        storage: { formatCssVariables, formatAiPrompt, formatPaletteJson, appendPaletteToHistory, deletePaletteFromHistory },
        variantView: { getVariantDisplayLabel },
        cardExport: { exportPaletteCardImage },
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
          photoExtractController.loadPhotoFromFile(result.file, {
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
