---
project: PoppoPalette
preset: vanilla-pwa-multi
updated_at: 2026-12-30
status: ready_for_release
active_step: AUDIT-08
locked_decisions:
  - コンセプトは「計算機」ではなく「素人のための配色プランナー」（Vanilla HTML/CSS/JS、外部API・CDN・ライブラリ一切不使用、GitHub Pages サブパス配信のため相対パス `./` 必須）
  - 固定データスキーマ `version: "1.0"`、`tokens` 8キー（`bg`, `surface`, `surfaceHover`, `border`, `text`, `textMuted`, `accent`, `accentText`）、`overrides` を不変契約とする
  - 履歴復元は `(seedHex, mode, variant)` からの再計算＋`overrides` 適用方式のため、既存6種（`standard`, `vivid`, `muted`, `soft`, `mono`, `paper`）の計算式は一切変更禁止。新レシピは新 `variant` キー追加、おまかせは決定論キー（`adv_surprise_a*_b*_c*`）で完全再現する
  - 未知の `variant` は PoppoPalette 側で `"standard"` にフォールバックする。将来移植先の HatoSta（Tauri）側では、未知の `variant` を受けても落とさず保存済み `tokens` 8色を直接使う契約とする
  - 4層一方向依存とクラシック `<script>` 12本読み込み順（`palette-oklch.js -> palette-adventure.js -> palette-core.js -> palette-storage.js -> palette-image-extract.js -> palette-card-export.js -> palette-share-target.js -> app-photo-ui.js -> app-variant-view.js -> app-detail-view.js -> app-events.js -> app-ui.js`）および `LAYER 2` 全4ファイルの純粋性（`document` / `window` / `localStorage` 参照0件）を厳守する
  - 新規・分割済みモジュール（`index.html` 276行 / `palette-oklch.js` 297行 / `palette-adventure.js` 293行 / `palette-storage.js` 288行 / `palette-image-extract.js` 282行 / `palette-card-export.js` 281行 / `palette-share-target.js` 214行 / `app-photo-ui.js` 281行 / `app-variant-view.js` 265行 / `app-detail-view.js` 261行 / `app-events.js` 257行）は 300行上限を厳守し、追記で肥大化させない（`app-ui.js` は 1,213行→387行へ縮小済み）
  - `paper` と冒険案では WCAG 基準（`text >= 7.0`, `textMuted >= 4.5`, `accentText >= 4.5`）および OKLCH の 3.0:1 ボタン面コントラスト自動調整（`accent vs bg/surface >= 3.0`）を保証し、無彩色（`OKLCH C < 0.02`）入力時の冒険案は決め打ちの相棒色を提案する
  - 画面表示および書き出し PNG カードから内部 `variant` ID や専門用語（`OKLCH`・`°`・`surfaceHover`）を排し、日本語ラベル・ひとことガイド・ミニ画面サムネで提示する（データ・コピー出力・`localStorage` 内の内部 `variant` ID は保持）
  - 写真色抽出・カード画像書き出し・Web Share Target で扱う画像は端末内処理のみとし、`localStorage` / IndexedDB への永続保存および外部送信は禁止する（共有受信時の一時キャッシュ `poppopalette-share-temp` も取得直後に即時削除し、`history.replaceState` で `?shared` を除去する）
  - Antigravity の検証は `AGENTS.md` 準拠の CLI 専用（全13 JSファイルの `node --check`・純粋性チェック・Node CLI 単体テスト・回帰検証）のみとし、ローカルサーバー起動およびブラウザ検証サブエージェントは使用禁止
parked_ideas:
  - `v1.7.4` の実機最終確認（GitHub Pages 反映後に 1〜2 回リロードし、色選択・タブ切替・個別微調整・コピー・画像共有／保存・履歴復元・写真抽出・共有受け取りが従来どおり動くか確認）
  - `AUDIT-09`（任意・次期構造整理）: `palette-core.js`（1,333行：`LAYER 1` 339行［`PALETTE_VARIANTS` 200行・`PALETTE_CONFIG` 132行］＋`LAYER 2` 985行）の 300行単位の段階分割（色変換ヘルパー群・定数定義の分離など）
  - `styles.css`（1,428行：基盤263行・機能別7セクション1,123行・レスポンシブ42行）の分割要否検討（ビルドなし PWA のリクエスト数増とのトレードオフを踏まえて判断）
  - `app-ui.js`（387行）の 300行以下化（任意）
  - `paper` Light＋黄（`#FACC15` → `#B08F05`）のオリーブ寄りが実機で気になる場合のみの予備案：塗り色維持＋濃い枠線（`text` 色）案の再評価
  - 他端末向け PNG アイコン（192px / 512px）の追加検討（現行テスト用タブレットでは `icon.svg` のみで Web Share Target 登録まで動作済みのため優先度低）
rejected_approaches:
  - id: REJ-01
    date: 2026-12-30
    idea: Antigravity でのローカルサーバー起動＋ブラウザ検証サブエージェント実行
    reason: 検証待機による途中停止（Needs you）が発生し開発サイクルが止まるため、CLI 専用検証へ完全移行し `AGENTS.md` に禁止を常駐化した
    do_not_retry_unless: エージェント側のヘッドレスブラウザ検証が非対話かつ安定動作する前提に変わらない限り再提案禁止
  - id: REJ-02
    date: 2026-12-30
    idea: 既存5テイスト（`standard`〜`mono`）を2軸マトリクスやプランナー型5レシピへ全面差し替え
    reason: ブラインド比較で現行5種を全廃する根拠が弱く（7対5）、再計算復元の仕様上、既存 `variant` の中身差し替えは過去履歴の色破壊を引き起こすため
    do_not_retry_unless: 履歴復元を保存済み `tokens` 直接復元へ移行し、既存履歴の色互換を不要と合意しない限り再提案禁止
  - id: REJ-03
    date: 2026-12-30
    idea: 冒険タブ常設枠への「ネオン（h+120）」追加および単一キー `"surprise"` による非決定論おまかせ保存
    reason: ネオンは Light モードで「補色パキッ」と見た目が近く視認性も落ちやすいため常設3案＋おまかせ（4枠 2×2）へ引き算し、おまかせは再計算復元できない単一キーを却下して決定論キーへ統一したため
    do_not_retry_unless: Light モードで補色パキッと明確に差別化できるネオン設計と、4枠 2×2 の引き算バランスを崩さないUI案が成立しない限り再提案禁止
  - id: REJ-04
    date: 2026-12-30
    idea: Light モードで `vivid(h)` 最大彩度探索のまま 3.0:1 ボタン面クランプなしで冒険案・`paper` を投入
    reason: 境界テストで Light 固定案11件・おまかせ45〜75通りが `accent vs bg/surface < 3.0:1`（黄の反転の相棒は1.29:1）となりボタン輪郭が背景に溶けたため、3.0:1 自動調整クランプを必須化した
    do_not_retry_unless: 塗り色コントラストに代わる枠線等でボタン視認性（3.0:1相当）を全色相で保証する新方式を検証しない限り再提案禁止
next_action: `HANDOFF.md` をリポジトリ直下へ上書きコミット＆プッシュして `v1.7.4` セーブポイントを確定したあと、GitHub Pages 反映後の実機動作確認を済ませ、必要に応じて `AUDIT-09`（`palette-core.js` 分割）または機能磨き込み／HatoSta（Tauri）移植準備へ進む
---

## 現在の到達点

- **最新リリース**: コミット `a2c058e`（`origin/main` 反映済み、PWA キャッシュ `poppopalette-v1.7.4`、SW プリキャッシュ全17件相対パス、作業ツリークリーン）。
- **PWA ネイティブ連携 3 本柱（`STEP-09`〜`11` / `v1.7.0` `39c5002` で完了・実機確認済み）**: 写真・カメラからのローカル色抽出（`palette-image-extract.js`）、1200×800 見本カード PNG 書き出し＆共有（`palette-card-export.js`）、Web Share Target 共有画像受信（`manifest.json`・`sw.js`・`palette-share-target.js`）。
- **UI 層（`LAYER 4`）分割完了（`AUDIT-05`〜`08`）**: `app-ui.js` を **1,213行 → 387行** へ縮小し、`app-photo-ui.js`（281行）・`app-variant-view.js`（265行 / `f5d7bb0`）・`app-detail-view.js`（261行 / `84a2d9d`）・`app-events.js`（257行 / `a2c058e`）の 4 モジュールをすべて 300行以内で独立分離済み。
- **検証状況**: `AUDIT-08` 時点で全13 JSファイルの `node --check`、12スクリプト `vm.Context` 初期化・主要フローシミュレーション、計 1,896 パターン（定番 984＋冒険 912）の回帰・WCAG 2.1 チェックが PASS。残る肥大ファイルは `palette-core.js`（1,333行）と `styles.css`（1,428行）の 2 点のみ。
