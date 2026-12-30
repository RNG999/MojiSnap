import { createGlobalTheme, createThemeContract, style } from "@vanilla-extract/css";

const PALETTE = {
  white: "255 255 255",
  black: "0 0 0",
  gray1: "244 244 245",
  gray2: "212 212 216",
  gray3: "161 161 170",
  gray4: "113 113 122",
  gray5: "24 24 27",
  gray6: "9 10 14",
  blue: "96 165 250",
  red1: "248 113 113",
  red2: "239 68 68",
} as const;

type PaletteChannel = (typeof PALETTE)[keyof typeof PALETTE];

function rgb(channel: PaletteChannel): string {
  return `rgb(${channel})`;
}

function rgba(channel: PaletteChannel, alpha: number): string {
  return `rgb(${channel} / ${alpha})`;
}

export const themeClass = style({});

const THEME_VALUES = {
  color: {
    surface: {
      base: rgba(PALETTE.gray5, 0.96),
      scrim: rgba(PALETTE.black, 0.4),
      deep: rgb(PALETTE.gray6),
    },
    tint: {
      subtle: rgba(PALETTE.white, 0.05),
      base: rgba(PALETTE.white, 0.08),
      strong: rgba(PALETTE.white, 0.16),
    },
    backdrop: {
      subtle: rgba(PALETTE.gray6, 0.35),
      strong: rgba(PALETTE.gray6, 0.78),
    },
    border: {
      subtle: rgba(PALETTE.white, 0.08),
      base: rgba(PALETTE.white, 0.1),
      strong: rgba(PALETTE.white, 0.24),
    },
    text: {
      primary: rgb(PALETTE.gray1),
      secondary: rgb(PALETTE.gray2),
      muted: rgb(PALETTE.gray3),
      subtle: rgb(PALETTE.gray4),
      inverse: rgb(PALETTE.gray5),
    },
    accent: {
      solid: rgb(PALETTE.gray1),
      hover: rgb(PALETTE.white),
      selection: rgb(PALETTE.blue),
      focus: rgba(PALETTE.blue, 0.85),
    },
    highlight: {
      bg: rgba(PALETTE.blue, 0.3),
      fg: rgb(PALETTE.white),
    },
    danger: {
      fg: rgb(PALETTE.red1),
      bg: rgba(PALETTE.red2, 0.85),
    },
  },
  font: {
    family: {
      sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif',
      mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    },
    size: {
      xs: "11px",
      sm: "12px",
      md: "13px",
      lg: "14px",
    },
  },
  radius: {
    xs: "4px",
    sm: "6px",
    md: "8px",
    lg: "12px",
    full: "9999px",
  },
  shadow: {
    sm: `0 4px 16px ${rgba(PALETTE.black, 0.32)}`,
    md: `0 10px 28px ${rgba(PALETTE.black, 0.4)}`,
    lg: `0 16px 42px ${rgba(PALETTE.black, 0.48)}`,
    xl: `0 24px 64px ${rgba(PALETTE.black, 0.65)}`,
  },
  layout: {
    edge: "20px",
  },
  icon: {
    stroke: {
      thin: "1.6",
      base: "1.9",
      bold: "2.2",
    },
  },
  zIndex: {
    max: "2147483647",
  },
} as const;

// すべてのサイズを px 固定にし、Shadow DOM の :host と promo 用 themeClass の双方へテーマ変数を定義する
export const vars = createThemeContract(THEME_VALUES);
createGlobalTheme(`:host, .${themeClass}`, vars, THEME_VALUES);
