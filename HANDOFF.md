---
project: PoppoPalette
preset: vanilla-pwa-multi
updated_at: 2026-12-30
status: ready_for_release
active_step: STEP-08
locked_decisions:
  - コンセプトは「計算機」ではなく「素人のための配色プランナー」（Vanilla HTML/CSS/JS、外部API・CDN・ライブラリ一切不使用、GitHub Pages サブパス配信のため相対パス `./` 必須）
  - 固定データスキーマ `version: "1.0"`、`tokens` 8キー（`bg`, `surface`, `surfaceHover`, `border`, `text`, `textMuted`, `accent`, `accentText`）、`overrides` を不変契約とする
  - 履歴復元は `(seedHex, mode, variant)` からの再計算＋`overrides` 適用方式のため、既存6種（`standard`, `vivid`, `muted`, `soft`, `mono`, `paper`）の計算式は一切変更禁止。新レシピは新 `variant` キー追加、おまかせは決定論キー（`adv_surprise_a*_b*_c*`）で完全再現する
  - 未知の `variant` は PoppoPalette 側で `"standard"` にフォールバックする。将来移植先の HatoSta（Tauri）側では、未知の `variant` を受けても落とさず保存済み `tokens` 8色を直接使う契約とする
  - 4層一方向依存（`index.html (L4) -> palette-storage.js (L3) -> palette-core.js (L1/L2) -> palette-adventure.js (L2) -> palette-oklch.js (L2)`）と `LAYER 2` 純粋性（`document` / `window` / `localStorage` 参照0件）を厳守する
  - `palette-oklch.js`（297行）・`palette-adventure.js`（293行）・`palette-storage.js`（288行）は 300行上限を厳守し、追記で肥大化させない
  - `paper` と冒険案では WCAG 基準（`text >= 7.0`, `textMuted >= 4.5`, `accentText >= 4.5`）および OKLCH の 3.0:1 ボタン面コントラスト自動調整（`accent vs bg/surface >= 3.0`）を保証し、無彩色（`OKLCH C < 0.02`）入力時の冒険案は決め打ちの相棒色を提案する
  - 画面表示から内部 `variant` ID や専門用語（`OKLCH`・`°`・`surfaceHover`）を排し、日本語ラベル・ひとことガイド・ミニ画面サムネで提示する（データ・コピー出力・`localStorage` 内の内部 `variant` ID は保持）
  - Antigravity の検証は `AGENTS.md` 準拠の CLI 専用（`node --check`・`vm.Script`・Node CLI 単体テスト）のみとし、ローカルサーバー起動およびブラウザ検証サブエージェントは使用禁止
parked_ideas:
  - Mode 3（肥大3ファイルの段階分割）: `palette-core.js`（1,333行）・`index.html`（1,119行）・`styles.css`（1,222行）を 300行目安へ段階分離（`LAYER 1` 定数分離、`LAYER 4` の `app-ui.js` 外出し等）
  - カメラ撮影／画像からの代表色抽出（`<input type="file" accept="image/*" capture="environment">`＋ローカル `<canvas>` によるオフライン完結の独立モジュール新設）
  - `paper` Light＋黄（`#FACC15` → `#B08F05`）のオリーブ寄りが実機で気になる場合のみの予備案：塗り色維持＋濃い枠線（`text` 色）案の再評価
  - SVG 非対応端末向け PNG アイコン（192/512）の追加検討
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
next_action: GitHub Pages（コミット `01f4f10` / `poppopalette-v1.4.3`）を実機で1〜2回リロードして `STEP-08` ミニ画面サムネとおまかせ復元を確認し、`HANDOFF.md` をリポジトリ直下へコミットしたあと、「肥大3ファイル（`palette-core.js` / `index.html` / `styles.css`）の1変数分割」か「カメラ／画像からの代表色抽出モジュール新設」のいずれかを選択して着手する
---

## 現在の到達点

- **最新リリース**: コミット `01f4f10`（`origin/main` 反映済み、PWA キャッシュ `poppopalette-v1.4.3`、作業ツリークリーン）。
- **配色生成と互換性**: 定番6種（既存5種＋OKLCH製「紙とインク」946パターン完全一致）と冒険4枠（補色パキッ・反転の相棒・色面ドン・決定論おまかせ51通り＝864パターン警告0件・色相衝突0件）を `version: "1.0"` の固定8トークン契約で両立。
- **プランナーUI（`STEP-06`〜`08` 完了）**: 画面上の内部ID・専門用語を日本語ひとことガイドへ統一し、プレビュー見本ボタン上寄せ・おまかせカード内「↻ 引き直す」・ミニ画面サムネ置換まで実装済み。
- **ファイル構成の健全性**: 新規切り出し層（`palette-oklch.js` 297行 / `palette-adventure.js` 293行 / `palette-storage.js` 288行 / `ARCHITECTURE.md` 94行 / `AGENTS.md` 57行）は基準内。一方、`palette-core.js`（1,333行）・`index.html`（1,119行）・`styles.css`（1,222行）は次期リファクタ候補として保留中。
