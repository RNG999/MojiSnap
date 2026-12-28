import { AbsoluteFill } from "remotion";
import { STYLE_TOKENS } from "../../../shared/config";

export function OutroScene({ opacity }: { readonly opacity: number }) {
  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(135deg, #f3f6fa 0%, #e4ebf4 100%)",
        color: "#0f172a",
        opacity,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        gap: 26,
      }}
    >
      <div
        style={{
          position: "relative",
          padding: "36px 72px",
          background: "#ffffff",
          border: "1.5px solid rgba(37, 99, 235, 0.35)",
          boxShadow: "0 20px 56px rgba(15, 23, 42, 0.12)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
        }}
      >
        <span
          style={{
            position: "absolute",
            top: -3,
            left: -3,
            width: 16,
            height: 16,
            borderTop: `3px solid ${STYLE_TOKENS.brandBlue}`,
            borderLeft: `3px solid ${STYLE_TOKENS.brandBlue}`,
          }}
        />
        <span
          style={{
            position: "absolute",
            top: -3,
            right: -3,
            width: 16,
            height: 16,
            borderTop: `3px solid ${STYLE_TOKENS.brandBlue}`,
            borderRight: `3px solid ${STYLE_TOKENS.brandBlue}`,
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: -3,
            left: -3,
            width: 16,
            height: 16,
            borderBottom: `3px solid ${STYLE_TOKENS.brandBlue}`,
            borderLeft: `3px solid ${STYLE_TOKENS.brandBlue}`,
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: -3,
            right: -3,
            width: 16,
            height: 16,
            borderBottom: `3px solid ${STYLE_TOKENS.brandBlue}`,
            borderRight: `3px solid ${STYLE_TOKENS.brandBlue}`,
          }}
        />
        <div style={{ fontSize: 60, fontWeight: 800, letterSpacing: "-0.03em" }}>MojiSnap</div>
        <div style={{ fontSize: 22, color: "#475569" }}>
          ページをまたぐ引用も、ローカル OCR でそのままコピー＆連結
        </div>
      </div>
      <div
        style={{
          display: "flex",
          gap: 28,
          marginTop: 4,
          fontSize: 16,
          fontFamily: STYLE_TOKENS.fontMono,
          color: "#475569",
        }}
      >
        <span>NDLOCR-Lite v2</span>
        <span style={{ opacity: 0.3 }}>/</span>
        <span>外部送信ゼロ</span>
        <span style={{ opacity: 0.3 }}>/</span>
        <span>activeTab のみ</span>
      </div>
    </AbsoluteFill>
  );
}
