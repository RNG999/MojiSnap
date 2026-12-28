import { STYLE_TOKENS } from "../../../shared/config";

export function NoteScene({
  firstText,
  secondText,
  joinedChars,
  opacity,
  translateY,
}: {
  readonly firstText: string;
  readonly secondText: string;
  readonly joinedChars: number;
  readonly opacity: number;
  readonly translateY: number;
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#ffffff",
        color: "#0f172a",
        padding: "64px 160px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 24,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid #e2e8f0",
          paddingBottom: 18,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 13,
              fontFamily: STYLE_TOKENS.fontMono,
              color: "#64748b",
              marginBottom: 6,
            }}
          >
            reading-log.md
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.02em" }}>
            読書メモ — 組版と構造
          </div>
        </div>
        <div
          style={{
            padding: "6px 12px",
            borderRadius: 8,
            background: "#f1f5f9",
            fontFamily: STYLE_TOKENS.fontMono,
            fontSize: 13,
            fontWeight: 600,
            color: "#334155",
          }}
        >
          Ctrl + V — 1回で貼り付け
        </div>
      </div>

      <div
        style={{
          opacity,
          transform: `translateY(${translateY}px)`,
          borderLeft: `4px solid ${STYLE_TOKENS.brandBlue}`,
          background: "#f8fafc",
          borderRadius: "0 12px 12px 0",
          padding: "28px 34px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
          fontSize: 22,
          lineHeight: 1.85,
          color: "#1e293b",
        }}
      >
        <p style={{ margin: 0 }}>{firstText}</p>
        <p style={{ margin: 0 }}>{secondText}</p>
      </div>

      <div
        style={{
          opacity,
          fontSize: 14,
          fontFamily: STYLE_TOKENS.fontMono,
          color: "#64748b",
        }}
      >
        p.4 + p.5 を連結済み（計 {joinedChars} 文字）
      </div>
    </div>
  );
}
