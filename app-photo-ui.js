/**
 * @file app-photo-ui.js
 * @layer LAYER 4 (Photo Extract UI Controller)
 * @responsibility Manages the local photo/camera color extraction panel, scaled canvas rendering, 5-chip dominant candidate selection, 7x7px canvas eyedropper marker, and canvas memory cleanup.
 * @inputs Photo extraction DOM element references, PoppoPaletteImageExtract pure functions, onSelectSeedHex callback, File/Blob objects (manual input or Web Share Target), and optional test env ({ document, URL, Image }).
 * @outputs PhotoExtractController ({ bindEvents, loadPhotoFromFile, closePanel }) via globalThis.PoppoPalettePhotoUi and CommonJS module.exports.
 * @dependencies ./palette-image-extract.js
 */

// === [LAYER 4: PHOTO EXTRACT UI CONTROLLER] ===

(function initializePoppoPalettePhotoUi(globalScope) {
  /** UI limits and plain-Japanese status copy for local photo color extraction. */
  const PHOTO_UI_CONFIG = Object.freeze({
    maxEdge: 560, // Caps longest canvas edge to match palette-image-extract.js defaults.
    maxCandidateColors: 5, // Matches the 5-column candidate chip layout in styles.css.
    sampleRadius: 3, // Radius 3 samples a 7x7px linear-RGB average around tap point.
    loadErrorMessage: "この画像は読み込めませんでした。JPEGかPNGで試してください",
    emptyExtractMessage: "色を抽出できませんでした。写真をタップするか別の画像を試してください",
  });

  /** @typedef {Record<string, HTMLElement>} PhotoExtractElements */
  /** @typedef {{ computeScaledDimensions: Function, extractDominantHexColors: Function, sampleAverageHex: Function }} ImageExtractApi */
  /** @typedef {{ onSuccess?: (candidates: string[]) => void, onError?: () => void }} LoadPhotoCallbacks */
  /** @typedef {{ bindEvents: () => void, loadPhotoFromFile: (file: File|Blob, callbacks?: LoadPhotoCallbacks) => void, closePanel: () => void }} PhotoExtractController */

  function normalizeStrictHex(rawHex) {
    if (typeof rawHex !== "string") return null;
    const match = rawHex.trim().match(/^#?([0-9A-Fa-f]{6})$/);
    return match ? `#${match[1].toUpperCase()}` : null;
  }

  /**
   * Creates an isolated UI controller for local photo/camera color extraction
   * and Web Share Target image loading without persisting image data.
   *
   * @param {{ elements: PhotoExtractElements, imageExtract?: ImageExtractApi, onSelectSeedHex: (hex: string) => void, env?: { document?: Document, URL?: typeof URL, Image?: typeof Image } }} options
   * @returns {PhotoExtractController}
   */
  function createPhotoExtractController(options) {
    const opts = options || {};
    const elements = opts.elements || {};
    const extractApi =
      opts.imageExtract || (globalScope && globalScope.PoppoPaletteImageExtract) || {};
    const onSelectSeedHex = typeof opts.onSelectSeedHex === "function" ? opts.onSelectSeedHex : () => {};
    const env = opts.env || {};
    const doc = env.document || (typeof document !== "undefined" ? document : null);
    const urlApi = env.URL || (typeof URL !== "undefined" ? URL : null);
    const ImageCtor = env.Image || (typeof Image !== "undefined" ? Image : null);

    const state = {
      rgba: null,
      width: 0,
      height: 0,
      candidates: [],
      selectedCandidateHex: "",
    };

    function clearStateAndCanvas() {
      state.rgba = null;
      state.width = 0;
      state.height = 0;
      state.candidates = [];
      state.selectedCandidateHex = "";
      if (elements.photoExtractCanvas) {
        elements.photoExtractCanvas.width = 0;
        elements.photoExtractCanvas.height = 0;
      }
    }

    function renderCandidates(candidates, selectedHex) {
      if (!doc || !elements.photoCandidatesGrid) return;
      const fragment = doc.createDocumentFragment();
      candidates.forEach((candidateHex) => {
        const chipButton = doc.createElement("button");
        chipButton.type = "button";
        chipButton.className = "photo-candidate-chip";
        chipButton.setAttribute("data-photo-hex", candidateHex);
        chipButton.setAttribute("aria-pressed", String(candidateHex === selectedHex));
        chipButton.setAttribute("aria-label", `写真から抽出した候補色 ${candidateHex} を基準色に適用`);

        const swatchElement = doc.createElement("span");
        swatchElement.className = "photo-candidate-swatch";
        swatchElement.style.backgroundColor = candidateHex;
        swatchElement.setAttribute("aria-hidden", "true");

        const hexElement = doc.createElement("span");
        hexElement.className = "photo-candidate-hex";
        hexElement.textContent = candidateHex;

        chipButton.appendChild(swatchElement);
        chipButton.appendChild(hexElement);
        fragment.appendChild(chipButton);
      });
      elements.photoCandidatesGrid.replaceChildren(fragment);
    }

    function showLoadError() {
      clearStateAndCanvas();
      if (elements.photoCanvasStage) elements.photoCanvasStage.hidden = true;
      if (elements.photoTapMarker) elements.photoTapMarker.hidden = true;
      if (elements.photoCandidatesGrid) elements.photoCandidatesGrid.replaceChildren();
      if (elements.photoExtractStatus) {
        elements.photoExtractStatus.textContent = PHOTO_UI_CONFIG.loadErrorMessage;
      }
      if (elements.photoExtractPanel) elements.photoExtractPanel.hidden = false;
    }

    function closePanel() {
      clearStateAndCanvas();
      if (elements.photoTapMarker) elements.photoTapMarker.hidden = true;
      if (elements.photoCanvasStage) elements.photoCanvasStage.hidden = false;
      if (elements.photoExtractStatus) elements.photoExtractStatus.textContent = "";
      if (elements.photoCandidatesGrid) elements.photoCandidatesGrid.replaceChildren();
      if (elements.photoExtractPanel) elements.photoExtractPanel.hidden = true;
    }

    function loadPhotoFromFile(selectedFile, callbacks) {
      if (!selectedFile || !urlApi || !ImageCtor) return;
      const onSuccess = callbacks && typeof callbacks.onSuccess === "function" ? callbacks.onSuccess : null;
      const onError = callbacks && typeof callbacks.onError === "function" ? callbacks.onError : null;
      const objectUrl = urlApi.createObjectURL(selectedFile);
      const imageElement = new ImageCtor();

      imageElement.onload = () => {
        urlApi.revokeObjectURL(objectUrl);
        const scaled = extractApi.computeScaledDimensions(
          imageElement.naturalWidth,
          imageElement.naturalHeight,
          PHOTO_UI_CONFIG.maxEdge
        );
        if (!scaled || scaled.width <= 0 || scaled.height <= 0) {
          showLoadError();
          if (onError) onError();
          return;
        }

        const canvas = elements.photoExtractCanvas;
        canvas.width = scaled.width;
        canvas.height = scaled.height;
        const context =
          canvas.getContext("2d", { willReadFrequently: true }) || canvas.getContext("2d");
        if (!context) {
          showLoadError();
          if (onError) onError();
          return;
        }

        let imageData;
        try {
          context.clearRect(0, 0, scaled.width, scaled.height);
          context.drawImage(imageElement, 0, 0, scaled.width, scaled.height);
          imageData = context.getImageData(0, 0, scaled.width, scaled.height);
        } catch (_canvasError) {
          showLoadError();
          if (onError) onError();
          return;
        }

        const candidates = extractApi.extractDominantHexColors(
          imageData.data,
          scaled.width,
          scaled.height,
          { maxColors: PHOTO_UI_CONFIG.maxCandidateColors }
        );

        state.rgba = imageData.data;
        state.width = scaled.width;
        state.height = scaled.height;
        state.candidates = candidates;

        if (elements.photoExtractPanel) elements.photoExtractPanel.hidden = false;
        if (elements.photoCanvasStage) elements.photoCanvasStage.hidden = false;
        if (elements.photoTapMarker) elements.photoTapMarker.hidden = true;

        if (candidates.length > 0) {
          const initialHex = candidates[0];
          state.selectedCandidateHex = initialHex;
          renderCandidates(candidates, initialHex);
          if (elements.photoExtractStatus) {
            elements.photoExtractStatus.textContent = `候補を${candidates.length}色出しました。写真をタップしても拾えます`;
          }
          onSelectSeedHex(initialHex);
        } else {
          state.selectedCandidateHex = "";
          renderCandidates([], "");
          if (elements.photoExtractStatus) {
            elements.photoExtractStatus.textContent = PHOTO_UI_CONFIG.emptyExtractMessage;
          }
        }
        if (onSuccess) onSuccess(candidates);
      };

      imageElement.onerror = () => {
        urlApi.revokeObjectURL(objectUrl);
        showLoadError();
        if (onError) onError();
      };

      imageElement.src = objectUrl;
    }

    function handleFileInputChange(inputElement) {
      const selectedFile = inputElement.files && inputElement.files[0];
      inputElement.value = "";
      if (!selectedFile) return;
      loadPhotoFromFile(selectedFile);
    }

    function handleCanvasClick(clickEvent) {
      if (!state.rgba || state.width <= 0 || state.height <= 0 || !elements.photoExtractCanvas) return;
      const canvasRect = elements.photoExtractCanvas.getBoundingClientRect();
      if (!canvasRect || canvasRect.width <= 0 || canvasRect.height <= 0) return;

      const relativeX = (clickEvent.clientX - canvasRect.left) / canvasRect.width;
      const relativeY = (clickEvent.clientY - canvasRect.top) / canvasRect.height;
      const canvasX = Math.max(0, Math.min(state.width - 1, Math.floor(relativeX * state.width)));
      const canvasY = Math.max(0, Math.min(state.height - 1, Math.floor(relativeY * state.height)));

      const sampledHex = extractApi.sampleAverageHex(
        state.rgba,
        state.width,
        state.height,
        canvasX,
        canvasY,
        PHOTO_UI_CONFIG.sampleRadius
      );
      if (!sampledHex) return;

      state.selectedCandidateHex = "";
      renderCandidates(state.candidates, "");
      if (elements.photoTapMarker) {
        elements.photoTapMarker.style.left = `${((canvasX + 0.5) / state.width) * 100}%`;
        elements.photoTapMarker.style.top = `${((canvasY + 0.5) / state.height) * 100}%`;
        elements.photoTapMarker.style.backgroundColor = sampledHex;
        elements.photoTapMarker.hidden = false;
      }
      if (elements.photoExtractStatus) {
        elements.photoExtractStatus.textContent = `写真から ${sampledHex} を拾いました。別の場所もタップできます`;
      }
      onSelectSeedHex(sampledHex);
    }

    function handleCandidateClick(clickEvent) {
      const candidateChip = clickEvent.target && clickEvent.target.closest
        ? clickEvent.target.closest(".photo-candidate-chip")
        : null;
      if (!candidateChip) return;
      const candidateHex = normalizeStrictHex(candidateChip.getAttribute("data-photo-hex") || "");
      if (!candidateHex) return;

      state.selectedCandidateHex = candidateHex;
      if (elements.photoTapMarker) elements.photoTapMarker.hidden = true;
      renderCandidates(state.candidates, candidateHex);
      onSelectSeedHex(candidateHex);
    }

    function bindEvents() {
      [elements.photoCameraInput, elements.photoLibraryInput].forEach((fileInput) => {
        if (fileInput) {
          fileInput.addEventListener("change", () => handleFileInputChange(fileInput));
        }
      });
      if (elements.photoExtractCloseButton) {
        elements.photoExtractCloseButton.addEventListener("click", () => closePanel());
      }
      if (elements.photoExtractCanvas) {
        elements.photoExtractCanvas.addEventListener("click", (ev) => handleCanvasClick(ev));
      }
      if (elements.photoCandidatesGrid) {
        elements.photoCandidatesGrid.addEventListener("click", (ev) => handleCandidateClick(ev));
      }
    }

    return Object.freeze({ bindEvents, loadPhotoFromFile, closePanel });
  }

  const photoUiApi = Object.freeze({ PHOTO_UI_CONFIG, createPhotoExtractController });
  if (typeof module !== "undefined" && module.exports) module.exports = photoUiApi;
  if (globalScope && typeof globalScope === "object") globalScope.PoppoPalettePhotoUi = photoUiApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
