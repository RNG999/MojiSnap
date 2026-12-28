import type { CSSProperties } from "react";
import { STYLE_TOKENS } from "../config";

export function SamplePassage({
  paragraphs,
  fontSize = 23,
  height = 380,
  gap = 14,
  opacity = 1,
  padding = "64px 0 0 74px",
  style,
}: {
  readonly paragraphs: readonly string[];
  readonly fontSize?: number;
  readonly height?: number;
  readonly gap?: number;
  readonly opacity?: number;
  readonly padding?: string;
  readonly style?: CSSProperties;
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#f7f1e3",
        color: "#2c241d",
        padding,
        boxSizing: "border-box",
        ...style,
      }}
    >
      <div
        style={{
          writingMode: "vertical-rl",
          fontFamily: STYLE_TOKENS.fontSerif,
          fontSize,
          lineHeight: 2.15,
          letterSpacing: "0.06em",
          height,
          opacity,
          display: "flex",
          flexDirection: "column",
          gap,
        }}
      >
        {paragraphs.map((text) => (
          <p key={text} style={{ margin: 0 }}>
            　{text}
          </p>
        ))}
      </div>
    </div>
  );
}
