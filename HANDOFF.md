---
project: PoppoPalette
preset: vanilla-pwa-multi
updated_at: 2026-12-30
status: ready_for_release
active_step: STEP-11
locked_decisions:
  - コンセプトは「計算機」ではなく「素人のための配色プランナー」（Vanilla HTML/CSS/JS、外部API・CDN・ライブラリ一切不使用、GitHub Pages サブパス配信のため相対パス `./` 必須）
  - 固定データスキーマ `version: "1.0"`、`tokens` 8キー（`bg`, `surface`, `surfaceHover`, `border`, `text`, `textMuted`, `accent`, `accentText`）、`overrides` を不変契約とする
  - 履歴復元は `(seedHex, mode, variant)` からの再計算＋`overrides` 適用方式のため、既存6種（`standard`, `vivid`, `muted`, `soft`, `mono`, `paper`）の計算式は一切変更禁止。新レシピは新 `variant` キー追加、おまかせは決定論キー（`adv_surprise_a*_b*_c*`）で完全再現する
  - 未知の `variant` は PoppoPalette 側で `"standard"` にフォールバックする。将来移植先の HatoSta（Tauri）側では、未知の `variant` を受けても落とさず保存済み `tokens` 8色を直接使う契約とする
  - 4層一方向依存とクラシック `<script>` 読み込み順（`palette-oklch.js -> palette-adventure.js -> palette-core.js -> palette-storage.js -> palette-image-extract.js -> palette-card-export.js -> palette-share-target.js -> app-ui.js`）および `LAYER 2` 全4ファイルの純粋性（`document` / `window` / `localStorage` 参照0件）を厳守する
  - 新規・分割済みモジュール（`index.html` 268行 / `palette-oklch.js` 297行 / `palette-adventure.js` 293行 / `palette-storage.js` 288行 / `palette-image-extract.js` 282行 / `palette-card-export.js` 281行 / `palette-share-target.js` 214行）は 300行上限を厳守し、追記で肥大化させない
  - `paper` と冒険案では WCAG 基準（`text >= 7.0`, `textMuted >= 4.5`, `accentText >= 4.5`）および OKLCH の 3.0:1 ボタン面コントラスト自動調整（`accent vs bg/surface >= 3.0`）を保証し、無彩色（`OKLCH C < 0.02`）入力時の冒険案は決め打ちの相棒色を提案する
  - 画面表示および書き出し PNG カードから内部 `variant` ID や専門用語（`OKLCH`・`°`・`surfaceHover`）を排し、日本語ラベル・ひとことガイド・ミニ画面サムネで提示する（データ・コピー出力・`localStorage` 内の内部 `variant` ID は保持）
  - 写真色抽出・カード画像書き出し・Web Share Target で扱う画像は端末内処理のみとし、`localStorage` / IndexedDB への永続保存および外部送信は禁止する（共有受信時の一時キャッシュ `poppopalette-share-temp` も取得直後に即時削除し、`history.replaceState` で `?shared` を除去する）
  - Antigravity の検証は `AGENTS.md` 準拠の CLI 専用（全9ファイルの `node --check`・純粋性チェック・Node CLI 単体テスト・回帰検証）のみとし、ローカルサーバー起動およびブラウザ検証サブエージェントは使用禁止
parked_ideas:
  - `AUDIT-05`（Mode 3 肥大3ファイルの段階分割）: `palette-core.js`（1,333行）・`app-ui.js`（1,213行）・`styles.css`（1,428行）を 300行目安へ 1 変数ずつ分離（例: `app-ui.js` からの写真抽出 UI 分離や `palette-core.js` の `LAYER 1` 定数分離）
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
next_action: `HANDOFF.md` をリポジトリ直下へ上書きコミット＆プッシュして `v1.7.0` マイルストーンを確定したあと、次セッションで `AUDIT-05`（肥大3ファイル：`palette-core.js` / `app-ui.js` / `styles.css` のいずれか1点の1変数分割）または HatoSta（Tauri）移植準備のいずれかを選択して着手する
---

## 現在の到達点

- **最新リリース**: コミット `39c5002`（`origin/main` 反映済み、PWA キャッシュ `poppopalette-v1.7.0`、作業ツリークリーン）。
- **配色生成と互換性**: 定番6種（既存5種＋OKLCH製「紙とインク」946パターン完全一致）と冒険4枠（補色パキッ・反転の相棒・色面ドン・決定論おまかせ51通り＝864パターン警告0件・色相衝突0件）の計1,810パターンを `version: "1.0"` 固定8トークン契約で維持。
- **PWA ネイティブ連携 3 本柱（`STEP-09`〜`11` 完了・実機確認済み）**:
  - `STEP-09`（`v1.5.0`）：写真・カメラからのローカル色抽出（`palette-image-extract.js` 282行・OKLab k-means 抽出＋透過除外 7×7px スポイト）。
  - `STEP-10`（`v1.6.0`）：1200×800 パレット見本カード PNG のローカル生成＆Web Share API / ダウンロード書き出し（`palette-card-export.js` 281行）。
  - `STEP-11`（`v1.7.0`）：Web Share Target による共有画像受け取り（`manifest.json`・`sw.js` 一時キャッシュ→303 リダイレクト・`palette-share-target.js` 214行）。実機タブレットでのギャラリー共有受信・画像書き出し・既存基本3機能まで確認済み。
- **構造整理の現在地（`AUDIT-04` 完了）**: `index.html` のインライン JS を `app-ui.js` へ外出しし、`index.html`（268行）と新規独立モジュール群はすべて 300行以内に収束。残る肥大3ファイル（`palette-core.js` 1,333行・`app-ui.js` 1,213行・`styles.css` 1,428行）を次期 `AUDIT-05` 候補として保留中。
