# MojiSnap

画面上の好きな範囲をドラッグ選択して OCR し、そのままクリップボードへコピーする Chrome 拡張機能（Manifest V3）です。  
国立国会図書館の **NDLOCR-Lite v2**（DEIMv2 レイアウト検出 ＋ PARSeq カスケード文字認識）を **ONNX Runtime Web**（WASM）と **OPFS キャッシュ** 上で完全ローカル実行します。

## 主な機能

- **範囲選択 OCR コピー**：拡張機能アイコンのクリック、または `Alt+Shift+C` で範囲選択モードを起動し、ドラッグした領域の文字を自動でクリップボードにコピー
- **縦書き・横書きの自動判定**：DEIMv2 がテキスト行の向き・読み順を自動判定し、ルビを除外して本文のみを抽出（右下のドックまたは `V` キーで `自動` / `横書き` / `縦書き` の手動切替も可能）
- **OPFS モデルキャッシュ**：初回のみ NDLOCR-Lite v2 の ONNX モデルをストリーミング取得して OPFS（Origin Private File System）に保存し、2回目以降はオフライン・高速に読み込み
- **ダークモード対応 & Web リーダー UI 自動回避**：黒背景＋白文字の自動反転と、電子書籍リーダー（`read.amazon.co.jp` 等）で本文に被さるヘッダー・フッター・ページ送りボタンの撮影時自動一時非表示に対応

## セットアップ & インストール（開発者モード）

1. このリポジトリをクローンし、`mise install` で `onnxruntime-web` の WASM ランタイムを `vendor/ort/` へ配置します。
   ```bash
   mise trust
   mise install
   ```
2. Chrome で `chrome://extensions` を開き、右上の **デベロッパー モード** を ON にします。
3. **パッケージ化されていない拡張機能を読み込む** から、このディレクトリを選択します。

## 使い方

1. OCR したいページで **MojiSnap アイコンをクリック**、または **`Alt+Shift+C`** を押します（ショートカットは `chrome://extensions/shortcuts` で変更可能）。
2. 必要に応じて右下のピルをクリック（または `V` キー）で `方向`（`自動` / `横書き` / `縦書き`）を切り替えます（`Esc` で終了）。
3. コピーしたい範囲をドラッグして離すと、OCR 結果が自動でクリップボードにコピーされます。

## ランタイムの更新

`onnxruntime-web` は [mise.toml](mise.toml) と [scripts/ort/install.mjs](scripts/ort/install.mjs) で管理しています：

```bash
mise up
```

## クレジット・ライセンス

- OCR モデルおよび文字セット定義は国立国会図書館（National Diet Library）による [NDLOCR-Lite](https://github.com/ndl-lab/ndlocr-lite)（**CC BY 4.0**）を使用しています。
