import type { ReactNode } from "react";
import { STYLE_TOKENS } from "../config";
import { BrowserFrame } from "./Browser";
import { StudioCanvas } from "./Studio";

// 全 3 枚で完全に同一のデスクトップ縮尺（1440x730 @ 0.8x = 1152x584）を共有
export const SLIDE_VIEWPORT = { width: 1440, height: 730, scale: 0.8 } as const;

export function SlideLayout({
  title,
  subtitle,
  right,
  overlay,
  children,
}: {
  readonly title: string;
  readonly subtitle: string;
  readonly right?: ReactNode;
  readonly overlay?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <StudioCanvas
      style={{
        display: "flex",
        flexDirection: "column",
        padding: "52px 64px 0",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 24,
          height: 94,
          flexShrink: 0,
          zIndex: 2,
        }}
      >
        <div>
          <h1
            style={{
              fontFamily: STYLE_TOKENS.fontSerif,
              fontSize: 42,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              lineHeight: 1.2,
              margin: 0,
              whiteSpace: "nowrap",
              color: STYLE_TOKENS.ink,
            }}
          >
            {title}
          </h1>
          <p
            style={{
              fontSize: 16,
              color: STYLE_TOKENS.inkMuted,
              margin: "10px 0 0",
            }}
          >
            {subtitle}
          </p>
        </div>

        {right && <div style={{ flexShrink: 0, paddingBottom: 4 }}>{right}</div>}
      </div>

      <div
        style={{
          marginTop: 34,
          flex: 1,
          display: "flex",
          zIndex: 2,
        }}
      >
        <BrowserFrame
          viewport={SLIDE_VIEWPORT}
          overlay={overlay}
          style={{
            width: "100%",
            height: 620,
            borderRadius: "14px 14px 0 0",
          }}
        >
          {children}
        </BrowserFrame>
      </div>
    </StudioCanvas>
  );
}
