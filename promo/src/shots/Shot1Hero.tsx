import { Badge, COLORS, canvasBase } from "../theme";

export function Shot1Hero() {
  return (
    <div style={{ ...canvasBase, display: "flex", padding: "56px 64px", gap: 48 }}>
      <div
        style={{
          flex: "0 0 460px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 22,
        }}
      >
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Badge label="NDLOCR-Lite v2" tone="accent" />
          <Badge label="外部送信ゼロ" tone="ok" />
        </div>
        <h1 style={{ fontSize: 52, lineHeight: 1.18, margin: 0, fontWeight: 800 }}>
          画面の好きな範囲を
          <br />
          ローカルAIで高精度OCR
        </h1>
        <p style={{ fontSize: 20, lineHeight: 1.65, color: COLORS.muted, margin: 0 }}>
          電子書籍の縦書き・PDFの2段組み・画像内テキストを、ブラウザ内完結でそのままコピー。
        </p>
        <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
          <div
            style={{
              padding: "12px 18px",
              borderRadius: 12,
              background: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            Alt + Shift + C で即スナップ
          </div>
        </div>
      </div>

      {/* Kindle 風セピアページ + 範囲選択オーバーレイのモック */}
      <div
        style={{
          flex: 1,
          borderRadius: 20,
          background: COLORS.sepiaBg,
          color: COLORS.sepiaText,
          position: "relative",
          boxShadow: "0 28px 80px rgba(0,0,0,0.55)",
          border: `1px solid ${COLORS.border}`,
          overflow: "hidden",
          padding: 44,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <div
          style={{
            writingMode: "vertical-rl",
            fontSize: 23,
            lineHeight: 2.1,
            letterSpacing: "0.08em",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          <p style={{ margin: 0 }}>
            　文章を構造として読み解くとき、行の折り返しや段組みの境界は本来、意味の区切りではない。
          </p>
          <p style={{ margin: 0 }}>
            　ローカル環境で完結する文字認識は、読書の流れを止めずに必要な一節だけを静かに手元へ残す。
          </p>
        </div>

        {/* 選択枠 */}
        <div
          style={{
            position: "absolute",
            inset: "74px 96px 124px 128px",
            border: "2px solid #ffffff",
            background: "rgba(56, 189, 248, 0.14)",
            boxShadow: "0 0 0 9999px rgba(9, 9, 11, 0.42)",
            borderRadius: 4,
          }}
        >
          <span
            style={{
              position: "absolute",
              right: 8,
              bottom: -34,
              background: COLORS.surface,
              color: COLORS.text,
              fontSize: 13,
              padding: "4px 10px",
              borderRadius: 8,
              border: `1px solid ${COLORS.border}`,
            }}
          >
            412 × 490
          </span>
        </div>

        {/* 下部操作ピル */}
        <div
          style={{
            position: "absolute",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "10px 18px",
            borderRadius: 999,
            background: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            color: COLORS.text,
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          <span>自動</span>
          <span style={{ opacity: 0.35 }}>|</span>
          <span>履歴 3</span>
          <span style={{ opacity: 0.35 }}>|</span>
          <span style={{ color: COLORS.muted }}>Esc 終了</span>
        </div>
      </div>
    </div>
  );
}
