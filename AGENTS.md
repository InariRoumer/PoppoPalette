---
doc_type: agent_instructions
project: PoppoPalette
preset: vanilla-pwa-multi
updated_at: 2026-12-30
---

# PoppoPalette Agent Instructions

## 1. Project Identity
- **目的**: 1色の基準色から Dark/Light・5テイストの UI 配色パレットを生成し、8トークンの個別微調整と CSS/AI指示/JSON 出力・履歴保存を行えるローカル完結 PWA。
- **技術スタック**: Vanilla HTML / CSS / JS のみ（外部ライブラリ・CDN・外部 API は一切不使用）。
- **配信前提**: GitHub Pages のサブパス配信（すべての静的参照・キャッシュ対象は `./` 始まりの相対パスを必須とする）。

## 2. Read Order
作業開始時は必ず以下の順で読み、必要な範囲だけを参照すること。
1. `AGENTS.md`（本ファイル：行動ルールと検証手順）
2. `HANDOFF.md`（存在する場合：現在の作業ステップ・決定事項・保留案・ボツ履歴）
3. `ARCHITECTURE.md`（構造変更・ファイル横断修正・責務確認時）

## 3. Verification Commands
変更後の検証は **CLI のみ** で完結させること。**ローカルサーバー（`http.server` 等）の起動およびブラウザ検証サブエージェントの実行は禁止**。
- **構文チェック**:
  - `node --check ./palette-oklch.js && node --check ./palette-adventure.js && node --check ./palette-core.js && node --check ./palette-storage.js && node --check ./palette-image-extract.js && node --check ./palette-card-export.js && node --check ./palette-share-target.js && node --check ./app-photo-ui.js && node --check ./app-variant-view.js && node --check ./app-detail-view.js && node --check ./app-events.js && node --check ./app-ui.js && node --check ./sw.js`
  - `index.html` に `src` 属性なしのインライン `<script>` が残っていないことを確認
- **純粋性チェック**:
  - `palette-oklch.js`・`palette-adventure.js`・`palette-core.js`・`palette-image-extract.js` の `LAYER 2` 内に `document` / `window` / `localStorage` 参照が 0 件であることを正規表現で確認
- **ロジック・後方互換チェック（Node CLI 単体検証）**:
  - 全5テイスト × Dark/Light × 極端色・色相サンプルでの WCAG 2.1 基準（`text >= 7:1`、`textMuted >= 4.5:1`、`accentText >= 4.5:1`）
  - `applyTokenOverrides` のイミュータブル適用・無効値除外・`accentText` 自動追従／明示優先
  - `variant` / `overrides` 欠損の旧履歴データ読み込みフォールバック（`"standard"` / `{}`）
- **変更範囲チェック**:
  - `git status -s` が指示書の `allowed_files` のみであり、禁止ファイルが未変更であること

## 4. Hard Rules
- **1変数ルール**: 指示スコープ外の編集・ついでリファクタリング・外部依存追加を禁止する。
- **4層一方向依存**: `LAYER 1 (CONFIG) -> LAYER 2 (PURE LOGIC) -> LAYER 3 (FORMATTERS & STORAGE) -> LAYER 4 (UI & EVENTS)` の逆流を禁止する。
- **固定スキーマ保護**: `version: "1.0"`・`tokens` 8キー構成・旧履歴の後方互換（欠損フィールドの安全なフォールバック）を壊さないこと。
- **静的プレビュー保護**: ライブUIプレビュー内の注記および非インタラクティブ `<span>` 見本ボタンの仕様を維持すること。
- **冒頭マニフェスト同期**: 編集したコードファイルの冒頭メタデータ（`@layer` / `@responsibility` / `@inputs` / `@outputs` / `@dependencies`）を常に最新に保つこと。
- **ファイル追加・分割時の同時更新**: ファイルを追加・分割した場合は、同ターン内で `ARCHITECTURE.md` と `sw.js`（`PRECACHE_ASSETS`・`CACHE_NAME`）を必ず同時更新すること。
- **ライセンス制約**: 商用利用可能なライセンス（MIT / Apache-2.0 等）以外の外部依存は一切導入禁止。
- **承認前コミット禁止**: ユーザー承認前に `git commit` や `git push` を実行しないこと。

## 5. Escalation Triggers
以下に該当した場合は推測で続行せず、即座に作業を止めてユーザーへ相談すること。
- 指示書の前提と実コードの実装に矛盾を見つけたとき。
- 1ファイルが 300行を超えそうで、責務分割の判断が必要になったとき。
- 同じ不具合の修正が 2回連続で失敗したとき。
- 固定データスキーマ（`version: "1.0"`・`tokens` 8キー）や旧履歴互換に影響する破壊的変更が避けられないとき。

## 6. Report Format
作業完了時は以下の3点のみを簡潔に報告し、コミット・プッシュはユーザー承認後に実行すること。
1. 変更ファイル一覧（パスと1行要約）
2. CLI 検証コマンドの実行結果（Pass / Fail）
3. 残課題・気づいた副作用
- 指示書に専用の報告フォーマット指定がある場合はそちらを優先すること。
