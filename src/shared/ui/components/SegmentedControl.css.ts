import { createVar, style } from "@vanilla-extract/css";
import { transitions } from "../motion";
import { vars } from "../tokens.css";

export const segPadVar = createVar();

const trackBase = style({
  position: "relative",
  borderRadius: vars.radius.md,
  background: vars.color.tint.base,
  padding: segPadVar,
});

export const trackMd = style([
  trackBase,
  {
    flex: 1,
    display: "flex",
    vars: { [segPadVar]: "3px" },
  },
]);

export const trackSm = style([
  trackBase,
  {
    display: "inline-flex",
    vars: { [segPadVar]: "2px" },
  },
]);

export const thumb = style({
  position: "absolute",
  top: segPadVar,
  bottom: segPadVar,
  left: segPadVar,
  borderRadius: vars.radius.sm,
  background: vars.color.accent.solid,
  pointerEvents: "none",
  zIndex: 0,
  transition: transitions([
    ["transform", "slow", "out"],
    ["width", "slow", "out"],
  ]),
});

const itemBase = style({
  position: "relative",
  zIndex: 1,
  flex: 1,
  borderRadius: vars.radius.sm,
  fontWeight: 600,
  whiteSpace: "nowrap",
  cursor: "pointer",
  ":hover": {
    color: vars.color.text.primary,
  },
  ":focus-visible": {
    outlineOffset: "-2px",
  },
});

export const itemMd = style([
  itemBase,
  {
    padding: "8px 10px",
    fontSize: vars.font.size.md,
    color: vars.color.text.secondary,
    transition: transitions([["color", "base"]]),
  },
]);

export const itemSm = style([
  itemBase,
  {
    padding: "4px 12px",
    fontSize: vars.font.size.xs,
    color: vars.color.text.muted,
    transition: transitions([["color", "fast"]]),
  },
]);

export const itemActive = style({
  color: vars.color.text.inverse,
  ":hover": {
    color: vars.color.text.inverse,
  },
});
