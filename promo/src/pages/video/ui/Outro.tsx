import { AbsoluteFill } from "remotion";
import { STYLE_TOKENS } from "../../../shared/config";

export function OutroScene({ opacity }: { readonly opacity: number }) {
  return (
    <AbsoluteFill
      style={{
        opacity,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        gap: 24,
      }}
    >
      <div
        style={{
          position: "relative",
          padding: "44px 84px",
          background: "#fcfbf8",
          border: "1px solid rgba(28, 25, 23, 0.12)",
          boxShadow: "0 20px 60px rgba(28, 25, 23, 0.1)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
        }}
      >
        <span
          style={{
            position: "absolute",
            top: -3,
            left: -3,
            width: 14,
            height: 14,
            borderTop: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
            borderLeft: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
          }}
        />
        <span
          style={{
            position: "absolute",
            top: -3,
            right: -3,
            width: 14,
            height: 14,
            borderTop: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
            borderRight: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: -3,
            left: -3,
            width: 14,
            height: 14,
            borderBottom: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
            borderLeft: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: -3,
            right: -3,
            width: 14,
            height: 14,
            borderBottom: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
            borderRight: `2.5px solid ${STYLE_TOKENS.selectionBlue}`,
          }}
        />

        <div
          style={{
            fontFamily: STYLE_TOKENS.fontSerif,
            fontSize: 34,
            fontWeight: 600,
            letterSpacing: "0.02em",
            color: STYLE_TOKENS.ink,
          }}
        >
          画面の文字を、そのまま手元へ
        </div>
        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "-0.01em",
            color: STYLE_TOKENS.inkMuted,
          }}
        >
          MojiSnap
        </div>
      </div>
    </AbsoluteFill>
  );
}
