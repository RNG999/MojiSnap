# MojiSnap

画面上の好きな範囲をドラッグ選択して OCR し、そのままクリップボードへコピー・履歴連結する Chrome 拡張機能（Manifest V3）です。  
国立国会図書館の **NDLOCR-Lite v2**（DEIMv2 レイアウト検出 ＋ PARSeq カスケード文字認識）を **ONNX Runtime Web**（WASM）と **OPFS キャッシュ** 上で完全ローカル実行します。

## 主な機能

- **範囲選択 OCR コピー & 同時連続起動**：拡張機能アイコンのクリック、または `Alt+Shift+C` で範囲選択モードを起動し、ドラッグした領域の文字を自動でクリップボードにコピー。処理中でも次の範囲選択を続けて投入でき、ジョブごとに進捗トーストが縦に積み上がります（個別キャンセル対応）。
- **クリップボード履歴 & 選択順連結**：OCR 結果と切り抜きサムネイルを最新 50 件まで時系列順（古い → 新しい、下に積む）で保存。`Alt+Shift+V`（またはドックの履歴ボタン / `C` キー / 完了トーストのクリック）でパネルを開き、単体コピー・展開プレビュー・選んだ順（`1 → 2 → 3...`）の連結コピー（区切り：`空行` / `改行` / `なし`）ができます。
- **縦書き・横書きの自動判定**：DEIMv2 がテキスト行の向き・読み順を自動判定し、ルビを除外して本文のみを抽出（右下のドックまたは `V` キーで `自動` / `横書き` / `縦書き` の手動切替も可能）。
- **OPFS モデルキャッシュ**：初回のみ NDLOCR-Lite v2 の ONNX モデルをストリーミング取得して OPFS（Origin Private File System）に保存し、2回目以降はオフライン・高速に読み込み。
- **ダークモード対応 & Web リーダー UI 自動回避**：黒背景＋白文字の自動反転と、電子書籍リーダー（`read.amazon.co.jp` 等）で本文に被さるヘッダー・フッター・ページ送りボタンの撮影時自動一時非表示に対応。

## セットアップ & インストール（開発者モード）

1. ツールと依存パッケージをインストールし、検証・ビルドを実行します。
   ```bash
   mise trust
   mise install
   pnpm install
   pnpm run check
   pnpm run build
   ```
   開発中に自動リビルドしたい場合は `pnpm run dev`（または `mise run dev`）を使います。
2. Chrome で `chrome://extensions` を開き、右上の **デベロッパー モード** を ON にします。
3. **パッケージ化されていない拡張機能を読み込む** から、このリポジトリの **`dist/`** ディレクトリを選択します。

## 技術構成・ディレクトリ構成（FSD）

- **UI**: React 19 + TypeScript + `@vanilla-extract/css`（デザイントークン管理・Shadow DOM 完全隔離）+ Lucide Icons
- **アーキテクチャ**: Feature-Sliced Design（`src/app`, `src/widgets`, `src/entities`, `src/shared`）
- **品質検証**: `tsc --noEmit` / `oxlint` / Steiger（FSD 境界検証） / `oxfmt`
- **ビルド**: Vite 6（`scripts/build.mjs` → `dist/`）
- **ツール管理**: [mise.toml](mise.toml)（Node 26 / pnpm 10）

## クレジット・ライセンス

- **NDLOCR-Lite v2**（国立国会図書館 / NDL Lab）: [ndl-lab/ndlocr-lite](https://github.com/ndl-lab/ndlocr-lite)（**CC BY 4.0**）
  - レイアウト検出モデル（DEIMv2）: Apache License 2.0 / バックボーン蒸留元: **Built with DINOv3**（Meta DINOv3 License）
  - 文字認識モデル（PARSeq）: Apache License 2.0
- **ONNX Runtime Web** (`onnxruntime-web`): MIT License
- **React / React DOM**: MIT License
- **Lucide React**: ISC License
