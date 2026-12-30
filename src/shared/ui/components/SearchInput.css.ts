import { style } from "@vanilla-extract/css";
import { transitions } from "../motion";
import { vars } from "../tokens.css";

export const root = style({
  position: "relative",
  display: "flex",
  alignItems: "center",
  gap: "6px",
  height: "32px",
  padding: "0 6px 0 10px",
  borderRadius: vars.radius.md,
  background: vars.color.tint.subtle,
  border: `1px solid ${vars.color.border.subtle}`,
  transition: transitions([
    ["border-color", "fast"],
    ["background-color", "fast"],
  ]),
  selectors: {
    "&:focus-within": {
      borderColor: vars.color.accent.focus,
      background: vars.color.tint.base,
    },
  },
});

export const icon = style({
  display: "inline-flex",
  color: vars.color.text.subtle,
  flexShrink: 0,
  pointerEvents: "none",
});

export const input = style({
  flex: 1,
  minWidth: 0,
  height: "100%",
  border: "none",
  outline: "none",
  background: "transparent",
  color: vars.color.text.primary,
  fontFamily: vars.font.family.sans,
  fontSize: vars.font.size.sm,
  lineHeight: 1.4,
  selectors: {
    "&::placeholder": {
      color: vars.color.text.subtle,
    },
    "&::-webkit-search-cancel-button": {
      appearance: "none",
    },
  },
});

export const matchCount = style({
  flexShrink: 0,
  fontSize: vars.font.size.xs,
  fontVariantNumeric: "tabular-nums",
  color: vars.color.text.muted,
  padding: "0 2px",
  userSelect: "none",
});

export const shortcut = style({
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: "20px",
  height: "20px",
  padding: "0 5px",
  borderRadius: vars.radius.xs,
  background: vars.color.tint.base,
  border: `1px solid ${vars.color.border.base}`,
  fontFamily: vars.font.family.mono,
  fontSize: vars.font.size.xs,
  lineHeight: 1,
  color: vars.color.text.subtle,
  userSelect: "none",
  pointerEvents: "none",
  selectors: {
    [`${root}:focus-within &`]: {
      display: "none",
    },
  },
  "@media": {
    "(hover: none)": {
      display: "none",
    },
  },
});

export const clearBtn = style({
  width: "22px",
  height: "22px",
  flexShrink: 0,
  borderRadius: vars.radius.sm,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  color: vars.color.text.muted,
  cursor: "pointer",
  transition: transitions([
    ["background-color", "fast"],
    ["color", "fast"],
  ]),
  ":hover": {
    backgroundColor: vars.color.tint.strong,
    color: vars.color.text.primary,
  },
});
