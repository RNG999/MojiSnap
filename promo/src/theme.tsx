import type { CSSProperties } from "react";

export const COLORS = {
  bg: "#09090b",
  bgElevated: "#121216",
  surface: "rgba(24, 24, 27, 0.94)",
  surfaceSoft: "rgba(255, 255, 255, 0.06)",
  border: "rgba(255, 255, 255, 0.14)",
  borderSubtle: "rgba(255, 255, 255, 0.08)",
  text: "#f4f4f5",
  muted: "#a1a1aa",
  accent: "#38bdf8",
  ok: "#4ade80",
  sepiaBg: "#f4ecd8",
  sepiaText: "#3b2f23",
} as const;

export const FONT_STACK =
  '"Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic UI", system-ui, -apple-system, sans-serif';

export const canvasBase: CSSProperties = {
  width: "100%",
  height: "100%",
  background: `radial-gradient(circle at 18% 18%, rgba(56, 189, 248, 0.14), transparent 46%), radial-gradient(circle at 84% 82%, rgba(74, 222, 128, 0.10), transparent 44%), ${COLORS.bg}`,
  color: COLORS.text,
  fontFamily: FONT_STACK,
  position: "relative",
  overflow: "hidden",
  boxSizing: "border-box",
};

export function Badge({
  label,
  tone = "neutral",
}: {
  readonly label: string;
  readonly tone?: "neutral" | "accent" | "ok";
}) {
  const color = tone === "accent" ? COLORS.accent : tone === "ok" ? COLORS.ok : COLORS.text;
  const bg =
    tone === "accent"
      ? "rgba(56, 189, 248, 0.14)"
      : tone === "ok"
        ? "rgba(74, 222, 128, 0.14)"
        : "rgba(255, 255, 255, 0.08)";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "7px 14px",
        borderRadius: 999,
        fontSize: 15,
        fontWeight: 600,
        color,
        background: bg,
        border: `1px solid ${COLORS.border}`,
        letterSpacing: "0.02em",
      }}
    >
      {label}
    </span>
  );
}
