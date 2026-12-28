import type { CSSProperties, ReactNode } from "react";
import { STYLE_TOKENS } from "../config";

// 窓辺の柔らかい環境光と超微細な紙の粒子感を重ねたスタジオ背景
export function StudioCanvas({
  children,
  tone = "warm",
  style,
}: {
  readonly children: ReactNode;
  readonly tone?: "warm" | "cool";
  readonly style?: CSSProperties;
}) {
  const bg =
    tone === "warm"
      ? "radial-gradient(ellipse 80% 70% at 88% 8%, #f8f8f9 0%, #eeeff1 54%, #e2e4e8 100%)"
      : "radial-gradient(ellipse 80% 70% at 85% 10%, #f8f9fb 0%, #eef0f4 55%, #e3e7ee 100%)";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: bg,
        color: STYLE_TOKENS.ink,
        fontFamily: STYLE_TOKENS.fontSans,
        fontFeatureSettings: '"palt"',
        position: "relative",
        overflow: "hidden",
        boxSizing: "border-box",
        ...style,
      }}
    >
      {/* 微細な紙粒子（SVG ノイズ） */}
      <svg
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          opacity: 0.032,
          pointerEvents: "none",
        }}
      >
        <filter id="mojisnap-paper-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#mojisnap-paper-grain)" />
      </svg>
      {children}
    </div>
  );
}
