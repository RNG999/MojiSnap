import { createTheme } from "@vanilla-extract/css";

// すべてのサイズを px 固定にすることで、Shadow DOM 内でホストページの html { font-size } 干渉を完全に防ぐ
export const [themeClass, vars] = createTheme({
  color: {
    surface: "rgba(24, 24, 27, 0.96)",
    surfaceElevated: "rgba(255, 255, 255, 0.075)",
    surfaceHover: "rgba(255, 255, 255, 0.05)",
    surfaceSubtle: "rgba(255, 255, 255, 0.08)",
    surfacePreview: "rgba(0, 0, 0, 0.4)",
    backdrop: "rgba(10, 12, 16, 0.35)",
    border: "rgba(255, 255, 255, 0.1)",
    borderSubtle: "rgba(255, 255, 255, 0.08)",
    borderStrong: "rgba(255, 255, 255, 0.22)",
    textPrimary: "#f4f4f5",
    textSecondary: "#d4d4d8",
    textMuted: "#a1a1aa",
    textSubtle: "#71717a",
    accentSolid: "#f4f4f5",
    accentSolidHover: "#ffffff",
    accentSolidText: "#18181b",
    selectionBlue: "#60a5fa",
    danger: "#f87171",
    dangerBg: "rgba(239, 68, 68, 0.85)",
  },
  font: {
    sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif',
    mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
  radius: {
    xs: "4px",
    sm: "6px",
    md: "8px",
    lg: "12px",
    full: "9999px",
  },
  shadow: {
    toast: "0 4px 16px rgba(0, 0, 0, 0.32)",
    dock: "0 10px 28px rgba(0, 0, 0, 0.4)",
    panel: "0 16px 42px rgba(0, 0, 0, 0.48)",
  },
  motion: {
    easeOut: "cubic-bezier(0.22, 1, 0.36, 1)",
  },
  zIndex: {
    max: "2147483647",
  },
});
