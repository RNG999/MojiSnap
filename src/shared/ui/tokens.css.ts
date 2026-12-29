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
  amber1: "254 240 138",
  amber2: "234 179 8",
  red1: "248 113 113",
  red2: "239 68 68",
} as const;

type PaletteChannel = (typeof PALETTE)[keyof typeof PALETTE];

function rgb(channel: PaletteChannel, alpha?: number): string {
  return alpha === undefined ? `rgb(${channel})` : `rgb(${channel} / ${alpha})`;
}

export const themeClass = style({});

const THEME_VALUES = {
  color: {
    surface: {
      base: rgb(PALETTE.gray5, 0.96),
      scrim: rgb(PALETTE.black, 0.4),
      deep: rgb(PALETTE.gray6),
    },
    tint: {
      subtle: rgb(PALETTE.white, 0.05),
      base: rgb(PALETTE.white, 0.08),
      strong: rgb(PALETTE.white, 0.16),
    },
    backdrop: {
      subtle: rgb(PALETTE.gray6, 0.35),
      strong: rgb(PALETTE.gray6, 0.78),
    },
    border: {
      subtle: rgb(PALETTE.white, 0.08),
      base: rgb(PALETTE.white, 0.1),
      strong: rgb(PALETTE.white, 0.24),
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
      focus: rgb(PALETTE.blue, 0.85),
    },
    highlight: {
      bg: rgb(PALETTE.amber2, 0.28),
      fg: rgb(PALETTE.amber1),
      border: rgb(PALETTE.amber2, 0.45),
    },
    danger: {
      fg: rgb(PALETTE.red1),
      bg: rgb(PALETTE.red2, 0.85),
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
    sm: `0 4px 16px ${rgb(PALETTE.black, 0.32)}`,
    md: `0 10px 28px ${rgb(PALETTE.black, 0.4)}`,
    lg: `0 16px 42px ${rgb(PALETTE.black, 0.48)}`,
    xl: `0 24px 64px ${rgb(PALETTE.black, 0.65)}`,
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
