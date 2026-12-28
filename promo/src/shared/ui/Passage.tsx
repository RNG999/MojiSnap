import type { CSSProperties } from "react";
import { SAMPLE_BOOK_TITLE, STYLE_TOKENS } from "../config";

// 文庫本・電子書斎の装丁と余白を意識した縦書き紙面
export function SamplePassage({
  paragraphs,
  chapter = SAMPLE_BOOK_TITLE,
  pageNumber = "42",
  progressRatio = 0.34,
  fontSize = 22,
  height = 410,
  gap = 18,
  opacity = 1,
  padding = "58px 0 0 64px",
  style,
}: {
  readonly paragraphs: readonly string[];
  readonly chapter?: string;
  readonly pageNumber?: string;
  readonly progressRatio?: number;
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
        background: STYLE_TOKENS.paperWarm,
        color: "#292524",
        padding,
        boxSizing: "border-box",
        position: "relative",
        ...style,
      }}
    >
      {/* 柱（上部章見出し） */}
      <div
        style={{
          position: "absolute",
          top: 22,
          right: 34,
          fontFamily: STYLE_TOKENS.fontSerif,
          fontSize: 11.5,
          letterSpacing: "0.14em",
          color: "rgba(41, 37, 36, 0.42)",
        }}
      >
        {chapter}
      </div>

      <div
        style={{
          writingMode: "vertical-rl",
          fontFamily: STYLE_TOKENS.fontSerif,
          fontSize,
          lineHeight: 2.2,
          letterSpacing: "0.06em",
          fontFeatureSettings: '"palt"',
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

      {/* ノンブルと静かな読書進捗バー */}
      <div
        style={{
          position: "absolute",
          left: 34,
          right: 34,
          bottom: 22,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          opacity: 0.55,
        }}
      >
        <span
          style={{
            fontFamily: STYLE_TOKENS.fontSerif,
            fontSize: 12,
            letterSpacing: "0.08em",
            color: "#57534e",
          }}
        >
          {pageNumber}
        </span>
        <div
          style={{
            flex: 1,
            maxWidth: 160,
            height: 2,
            borderRadius: 999,
            background: "rgba(41, 37, 36, 0.12)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${Math.round(progressRatio * 100)}%`,
              height: "100%",
              background: "rgba(41, 37, 36, 0.45)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
