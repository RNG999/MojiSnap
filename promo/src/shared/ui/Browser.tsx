import type { CSSProperties, ReactNode } from "react";
import { STYLE_TOKENS } from "../config";
import { ExtensionUiScope } from "./Scope";

export function BrowserFrame({
  url,
  children,
  overlay,
  style,
}: {
  readonly url: string;
  readonly children: ReactNode;
  readonly overlay?: ReactNode;
  readonly style?: CSSProperties;
}) {
  return (
    <div
      style={{
        borderRadius: 12,
        overflow: "hidden",
        border: "1px solid rgba(20, 20, 22, 0.14)",
        boxShadow: "0 24px 64px rgba(20, 20, 22, 0.16), 0 4px 14px rgba(20, 20, 22, 0.06)",
        background: "#ffffff",
        display: "flex",
        flexDirection: "column",
        ...style,
      }}
    >
      <div
        style={{
          height: 36,
          background: "#f5f5f4",
          borderBottom: "1px solid rgba(20, 20, 22, 0.08)",
          display: "flex",
          alignItems: "center",
          padding: "0 14px",
          gap: 12,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#d4d4d8" }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#d4d4d8" }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#d4d4d8" }} />
        </div>
        <div
          style={{
            flex: 1,
            maxWidth: 420,
            height: 22,
            borderRadius: 6,
            background: "#ffffff",
            border: "1px solid rgba(20, 20, 22, 0.08)",
            display: "flex",
            alignItems: "center",
            padding: "0 10px",
            fontSize: 11,
            color: "#71717a",
            fontFamily: STYLE_TOKENS.fontMono,
          }}
        >
          {url}
        </div>
      </div>
      <div
        style={{
          flex: 1,
          position: "relative",
          overflow: "hidden",
          transform: "translateZ(0)",
        }}
      >
        {children}
        {overlay && <ExtensionUiScope>{overlay}</ExtensionUiScope>}
      </div>
    </div>
  );
}
