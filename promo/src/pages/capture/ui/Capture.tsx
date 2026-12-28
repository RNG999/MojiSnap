import { SAMPLE_PARAGRAPHS, STYLE_TOKENS } from "../../../shared/config";
import { NOOP } from "../../../shared/lib";
import { BrowserFrame, Keycap, SamplePassage, SelectionOverlay } from "../../../shared/ui";

export function CaptureSlide() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "linear-gradient(135deg, #f3f6fa 0%, #e4ebf4 55%, #dbe4f0 100%)",
        color: "#0f172a",
        fontFamily: STYLE_TOKENS.fontSans,
        position: "relative",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
      }}
    >
      <div
        style={{
          width: 500,
          padding: "0 36px 0 60px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 24,
          zIndex: 2,
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 7,
              background: "#0f172a",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span
              style={{
                width: 14,
                height: 14,
                border: "2px solid #60a5fa",
                borderRadius: 2,
              }}
            />
          </span>
          <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em" }}>MojiSnap</span>
        </div>

        <h1
          style={{
            fontSize: 48,
            fontWeight: 800,
            lineHeight: 1.18,
            letterSpacing: "-0.03em",
            margin: 0,
          }}
        >
          画面の文字を、
          <br />
          選んだ範囲のまま
          <br />
          <span style={{ color: STYLE_TOKENS.brandBlue }}>そのままコピー</span>
        </h1>

        <p style={{ fontSize: 17, lineHeight: 1.65, color: "#475569", margin: 0 }}>
          縦書きも横書きも、ドラッグするだけで認識
          <br />
          外部送信ゼロ・ブラウザ内完結のローカル OCR
        </p>

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
          <Keycap>Alt</Keycap>
          <span style={{ color: "#94a3b8", fontSize: 13 }}>+</span>
          <Keycap>Shift</Keycap>
          <span style={{ color: "#94a3b8", fontSize: 13 }}>+</span>
          <Keycap>C</Keycap>
          <span style={{ fontSize: 13, color: "#64748b", marginLeft: 8 }}>で即起動</span>
        </div>
      </div>

      <div style={{ position: "absolute", left: 492, top: 52, width: 788, height: 700 }}>
        <BrowserFrame
          url="reader.example.jp/book/04"
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "16px 0 0 16px",
            boxShadow: "-12px 28px 64px rgba(15, 23, 42, 0.18), 0 4px 16px rgba(15, 23, 42, 0.08)",
          }}
          overlay={
            <SelectionOverlay
              dir="auto"
              historyCount={3}
              initialPanelOpen
              previewRect={{ x: 52, y: 42, width: 404, height: 420 }}
              onChangeDir={NOOP}
              onSelectRect={NOOP}
              onOpenClipboard={NOOP}
              onClose={NOOP}
            />
          }
        >
          <SamplePassage paragraphs={SAMPLE_PARAGRAPHS} />
        </BrowserFrame>
      </div>
    </div>
  );
}
