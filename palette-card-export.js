/**
 * @file palette-card-export.js
 * @layer LAYER 4 (Card Image Export & Share)
 * @responsibility Generates a 1200x800 PNG specimen card of the active palette locally via Canvas 2D API and shares via Web Share API with PNG download fallback.
 * @inputs PaletteRecord ({ seedHex, mode, variant, tokens, overrides }), plain-Japanese displayLabel, optional CanvasRenderingContext2D, and optional env dependencies.
 * @outputs PaletteCardModel objects, rendered Canvas 2D specimen cards, and async share/download status objects via globalThis.PoppoPaletteCardExport and CommonJS module.exports.
 * @dependencies None (uses browser Canvas 2D / Web Share / Blob URL APIs only; injectable env for CLI testing).
 */

// === [LAYER 4: CARD IMAGE EXPORT & SHARE] ===

(function initializePoppoPaletteCardExport(globalScope) {
  /** Layout, typography, and token-label constants for the 1200x800 (3:2) specimen card. */
  const CARD_EXPORT_CONFIG = Object.freeze({
    width: 1200, // Standard 3:2 landscape width for legible SNS / memo previews.
    height: 800, // Standard 3:2 landscape height paired with width=1200.
    brandLabel: "PoppoPalette", // Brand header watermark text.
    paddingX: 56, // Symmetric horizontal outer margin (56 + 460 + 38 + 590 + 56 = 1200).
    contentTop: 154, // Vertical start below header and divider line.
    contentHeight: 590, // Leaves exact 56px bottom margin (154 + 590 + 56 = 800).
    leftWidth: 460, // Left mini UI preview area width.
    columnGap: 38, // Horizontal gap between mini preview and token grid.
    rightWidth: 590, // Right 2x4 token card grid width.
    gridGap: 18, // Gutter between the 2x4 token cards.
    cardRadius: 18, // Outer panel corner radius.
    itemRadius: 14, // Individual token card corner radius.
    controlRadius: 10, // Sample button, list row, and color swatch corner radius.
    fontSans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Noto Sans JP", sans-serif',
    fontMono: 'ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace',
    /** Fixed 8-token display order with plain-Japanese labels (no internal keys drawn on card). */
    tokenMeta: Object.freeze([
      Object.freeze({ key: "bg", label: "背景" }),
      Object.freeze({ key: "surface", label: "カード面" }),
      Object.freeze({ key: "surfaceHover", label: "ホバー面" }),
      Object.freeze({ key: "border", label: "枠線" }),
      Object.freeze({ key: "text", label: "メイン文字" }),
      Object.freeze({ key: "textMuted", label: "補助文字" }),
      Object.freeze({ key: "accent", label: "ボタン色" }),
      Object.freeze({ key: "accentText", label: "ボタン文字" }),
    ]),
  });

  /** @typedef {{ key: string, label: string, hex: string }} PaletteCardTokenItem */
  /** @typedef {{ width: number, height: number, brandLabel: string, mode: "dark"|"light", modeLabel: "Dark"|"Light", title: string, seedHex: string, filename: string, shareText: string, tokens: Record<string, string>, items: PaletteCardTokenItem[] }} PaletteCardModel */
  /** @typedef {{ status: "shared"|"downloaded"|"cancelled"|"error", filename?: string, reason?: string }} ExportCardResult */

  function normalizeStrictHex(rawHex) {
    if (typeof rawHex !== "string") return null;
    const match = rawHex.trim().match(/^#?([0-9A-Fa-f]{6})$/);
    return match ? `#${match[1].toUpperCase()}` : null;
  }

  /**
   * Builds a pure structured card model from a palette record and Japanese
   * display label. Returns null when record or required 8 tokens are invalid.
   *
   * @param {Object} record
   * @param {string} displayLabel
   * @returns {PaletteCardModel|null}
   */
  function buildPaletteCardModel(record, displayLabel) {
    if (!record || typeof record !== "object" || !record.tokens || typeof record.tokens !== "object") return null;
    const seedHex = normalizeStrictHex(record.seedHex);
    if (!seedHex) return null;

    const normalizedTokens = {};
    const items = [];
    for (let i = 0; i < CARD_EXPORT_CONFIG.tokenMeta.length; i += 1) {
      const meta = CARD_EXPORT_CONFIG.tokenMeta[i];
      const tokenHex = normalizeStrictHex(record.tokens[meta.key]);
      if (!tokenHex) return null;
      normalizedTokens[meta.key] = tokenHex;
      items.push({ key: meta.key, label: meta.label, hex: tokenHex });
    }

    const mode = record.mode === "light" ? "light" : "dark";
    const modeLabel = mode === "light" ? "Light" : "Dark";
    const hasOverrides = Boolean(record.overrides && typeof record.overrides === "object" && Object.keys(record.overrides).length > 0);
    const labelText = typeof displayLabel === "string" && displayLabel.trim().length > 0 ? displayLabel.trim() : "標準";
    const title = `${labelText} ・ ${modeLabel}${hasOverrides ? "（調整済）" : ""}`;
    const filename = `poppopalette-${mode}-${seedHex.slice(1).toLowerCase()}.png`;
    const shareText = `${title} / 基準色 ${seedHex}`;

    return {
      width: CARD_EXPORT_CONFIG.width,
      height: CARD_EXPORT_CONFIG.height,
      brandLabel: CARD_EXPORT_CONFIG.brandLabel,
      mode,
      modeLabel,
      title,
      seedHex,
      filename,
      shareText,
      tokens: normalizedTokens,
      items,
    };
  }

  function drawRoundedRect(ctx, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function fillStrokeBox(ctx, x, y, width, height, radius, fillColor, strokeColor) {
    drawRoundedRect(ctx, x, y, width, height, radius);
    if (fillColor) { ctx.fillStyle = fillColor; ctx.fill(); }
    if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function drawText(ctx, text, x, y, font, color, align = "left", baseline = "alphabetic") {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(text, x, y);
  }

  /**
   * Draws a 1200x800 palette specimen card onto the provided Canvas 2D context.
   * Uses manual rounded-rect paths so environments without ctx.roundRect work safely.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {PaletteCardModel} model
   * @returns {void}
   */
  function renderPaletteCardToCanvas(ctx, model) {
    if (!ctx || !model || !model.tokens) return;
    const { tokens, items } = model;
    const cfg = CARD_EXPORT_CONFIG;

    // 1. Full background & header
    ctx.fillStyle = tokens.bg;
    ctx.fillRect(0, 0, model.width, model.height);
    drawText(ctx, model.brandLabel, cfg.paddingX, 64, `600 20px ${cfg.fontSans}`, tokens.textMuted);
    drawText(ctx, model.title, cfg.paddingX, 110, `700 34px ${cfg.fontSans}`, tokens.text);

    const seedLabel = `基準色 ${model.seedHex}`;
    const seedRightX = model.width - cfg.paddingX;
    drawText(ctx, seedLabel, seedRightX, 102, `600 22px ${cfg.fontMono}`, tokens.textMuted, "right");
    const seedTextWidth = typeof ctx.measureText === "function" ? ctx.measureText(seedLabel).width : 170;
    ctx.beginPath();
    ctx.arc(seedRightX - seedTextWidth - 24, 94, 12, 0, Math.PI * 2);
    ctx.fillStyle = model.seedHex;
    ctx.fill();
    ctx.strokeStyle = tokens.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = tokens.border;
    ctx.fillRect(cfg.paddingX, 132, model.width - cfg.paddingX * 2, 1);

    // 2. Left area: Mini UI preview card
    const leftX = cfg.paddingX;
    const topY = cfg.contentTop;
    fillStrokeBox(ctx, leftX, topY, cfg.leftWidth, cfg.contentHeight, cfg.cardRadius, tokens.surface, tokens.border);

    const innerX = leftX + 28;
    const innerW = cfg.leftWidth - 56;
    ctx.beginPath();
    ctx.arc(innerX + 8, topY + 42, 7, 0, Math.PI * 2);
    ctx.fillStyle = tokens.accent;
    ctx.fill();
    drawText(ctx, "画面イメージ", innerX + 24, topY + 48, `600 18px ${cfg.fontSans}`, tokens.textMuted);
    ctx.fillStyle = tokens.border;
    ctx.fillRect(innerX, topY + 70, innerW, 1);
    drawText(ctx, "配色の見本カード", innerX, topY + 122, `700 26px ${cfg.fontSans}`, tokens.text);
    drawText(ctx, "主要パーツの配色バランスを確認できます。", innerX, topY + 158, `400 17px ${cfg.fontSans}`, tokens.textMuted);

    const btnY = topY + 196;
    const btnW = Math.floor((innerW - 14) / 2);
    const btnH = 54;
    fillStrokeBox(ctx, innerX, btnY, btnW, btnH, cfg.controlRadius, tokens.accent, null);
    drawText(ctx, "主要ボタン例", innerX + btnW / 2, btnY + btnH / 2, `700 18px ${cfg.fontSans}`, tokens.accentText, "center", "middle");
    const secBtnX = innerX + btnW + 14;
    fillStrokeBox(ctx, secBtnX, btnY, btnW, btnH, cfg.controlRadius, tokens.surfaceHover, tokens.border);
    drawText(ctx, "サブボタン例", secBtnX + btnW / 2, btnY + btnH / 2, `600 18px ${cfg.fontSans}`, tokens.text, "center", "middle");

    const listY = btnY + btnH + 30;
    const rowH = 74;
    fillStrokeBox(ctx, innerX, listY, innerW, rowH, cfg.controlRadius, tokens.bg, tokens.border);
    drawText(ctx, "通常リスト項目", innerX + 20, listY + rowH / 2, `600 19px ${cfg.fontSans}`, tokens.text, "left", "middle");
    const row2Y = listY + rowH + 16;
    fillStrokeBox(ctx, innerX, row2Y, innerW, rowH, cfg.controlRadius, tokens.surfaceHover, tokens.border);
    drawText(ctx, "ホバー・選択状態の例", innerX + 20, row2Y + rowH / 2, `600 19px ${cfg.fontSans}`, tokens.text, "left", "middle");

    // 3. Right area: 2x4 token cards
    const rightX = leftX + cfg.leftWidth + cfg.columnGap;
    const cellW = Math.floor((cfg.rightWidth - cfg.gridGap) / 2);
    const cellH = Math.floor((cfg.contentHeight - cfg.gridGap * 3) / 4);
    for (let i = 0; i < items.length; i += 1) {
      const cx = rightX + (i % 2) * (cellW + cfg.gridGap);
      const cy = topY + Math.floor(i / 2) * (cellH + cfg.gridGap);
      const item = items[i];
      fillStrokeBox(ctx, cx, cy, cellW, cellH, cfg.itemRadius, tokens.surface, tokens.border);
      const swatchSize = 74;
      const swatchX = cx + 22;
      const swatchY = cy + Math.floor((cellH - swatchSize) / 2);
      fillStrokeBox(ctx, swatchX, swatchY, swatchSize, swatchSize, cfg.controlRadius, item.hex, tokens.border);
      const textX = swatchX + swatchSize + 20;
      drawText(ctx, item.label, textX, cy + 56, `600 19px ${cfg.fontSans}`, tokens.textMuted);
      drawText(ctx, item.hex, textX, cy + 94, `700 24px ${cfg.fontMono}`, tokens.text);
    }
  }

  /**
   * Generates a 1200x800 PNG Blob for the given palette and shares it via Web
   * Share API when supported, falling back to local PNG download otherwise.
   *
   * @param {Object} record
   * @param {string} displayLabel
   * @param {Object} [env]
   * @returns {Promise<ExportCardResult>}
   */
  async function exportPaletteCardImage(record, displayLabel, env) {
    const model = buildPaletteCardModel(record, displayLabel);
    if (!model) return { status: "error", reason: "invalid_record" };

    const doc = env && env.document ? env.document : typeof document !== "undefined" ? document : null;
    const nav = env && "navigator" in env ? env.navigator : typeof navigator !== "undefined" ? navigator : null;
    const urlApi = env && env.URL ? env.URL : typeof URL !== "undefined" ? URL : null;
    const FileCtor = env && "File" in env ? env.File : typeof File !== "undefined" ? File : null;
    if (!doc || typeof doc.createElement !== "function") return { status: "error", reason: "no_document" };

    const canvas = doc.createElement("canvas");
    canvas.width = model.width;
    canvas.height = model.height;
    let blob = null;
    try {
      const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
      if (!ctx) return { status: "error", reason: "no_context" };
      renderPaletteCardToCanvas(ctx, model);
      blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (!blob) return { status: "error", reason: "blob_failed" };

    if (typeof FileCtor === "function" && nav && typeof nav.share === "function" && typeof nav.canShare === "function") {
      try {
        const file = new FileCtor([blob], model.filename, { type: "image/png" });
        if (nav.canShare({ files: [file] }) === true) {
          await nav.share({ files: [file], title: model.brandLabel, text: model.shareText });
          return { status: "shared", filename: model.filename };
        }
      } catch (shareError) {
        if (shareError && shareError.name === "AbortError") return { status: "cancelled", filename: model.filename };
      }
    }

    if (!urlApi || typeof urlApi.createObjectURL !== "function" || typeof urlApi.revokeObjectURL !== "function") {
      return { status: "error", reason: "no_url_api" };
    }
    const objectUrl = urlApi.createObjectURL(blob);
    try {
      const downloadLink = doc.createElement("a");
      downloadLink.href = objectUrl;
      downloadLink.download = model.filename;
      if (doc.body && typeof doc.body.appendChild === "function") doc.body.appendChild(downloadLink);
      downloadLink.click();
      if (doc.body && typeof doc.body.removeChild === "function") doc.body.removeChild(downloadLink);
      return { status: "downloaded", filename: model.filename };
    } finally {
      urlApi.revokeObjectURL(objectUrl);
    }
  }

  const cardExportApi = Object.freeze({ CARD_EXPORT_CONFIG, buildPaletteCardModel, renderPaletteCardToCanvas, exportPaletteCardImage });
  if (typeof module !== "undefined" && module.exports) module.exports = cardExportApi;
  if (globalScope && typeof globalScope === "object") globalScope.PoppoPaletteCardExport = cardExportApi;
})(typeof globalThis !== "undefined" ? globalThis : this);
