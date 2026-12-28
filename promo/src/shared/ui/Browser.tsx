import type { CSSProperties, ReactNode } from "react";
import { ExtensionUiScope } from "./Scope";

export function BrowserFrame({
  children,
  overlay,
  viewport,
  style,
}: {
  readonly children: ReactNode;
  readonly overlay?: ReactNode;
  // 実デスクトップ解像度を一定倍率で収めることで、全スライドの UI 縮尺と余白を統一する
  readonly viewport?: { readonly width: number; readonly height: number; readonly scale: number };
  readonly style?: CSSProperties;
}) {
  const inner = (
    <>
      {children}
      {overlay && <ExtensionUiScope>{overlay}</ExtensionUiScope>}
    </>
  );

  return (
    <div
      style={{
        borderRadius: 14,
        overflow: "hidden",
        border: "1px solid rgba(28, 25, 23, 0.12)",
        boxShadow:
          "0 2px 6px rgba(28, 25, 23, 0.05), 0 18px 42px rgba(28, 25, 23, 0.11), 0 40px 84px rgba(28, 25, 23, 0.08)",
        background: "#ffffff",
        display: "flex",
        flexDirection: "column",
        ...style,
      }}
    >
      <div
        style={{
          height: 36,
          background: "#f4f2ee",
          borderBottom: "1px solid rgba(28, 25, 23, 0.08)",
          display: "flex",
          alignItems: "center",
          padding: "0 14px",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", gap: 6 }}>
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#d6d3cd" }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#d6d3cd" }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: "#d6d3cd" }} />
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
        {viewport ? (
          <div
            style={{
              width: viewport.width,
              height: viewport.height,
              transform: `scale(${viewport.scale})`,
              transformOrigin: "top left",
              position: "relative",
            }}
          >
            {inner}
          </div>
        ) : (
          inner
        )}
      </div>
    </div>
  );
}
