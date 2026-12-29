import { style } from "@vanilla-extract/css";
import { DOCK_ANCHOR_NAME } from "../../../shared/config";
import { animation, backdropIn, transitions, vars } from "../../../shared/ui";

const LAYER = {
  guide: 1,
  selection: 2,
  reticle: 3,
  dock: 4,
} as const;

const CORNER_SIZE = "10px";
const CORNER_OFFSET = "-2px";
const CORNER_STROKE = "2.5px";

export const root = style({
  position: "fixed",
  inset: 0,
  zIndex: vars.zIndex.max,
  pointerEvents: "auto",
  touchAction: "none",
});

export const backdrop = style({
  position: "fixed",
  inset: 0,
  background: vars.color.backdrop.subtle,
  cursor: "none",
  userSelect: "none",
  touchAction: "none",
  animation: animation(backdropIn, "fast"),
  transition: transitions([["background-color", "fast"]]),
});

export const backdropDragging = style({
  background: "transparent",
});

export const guideX = style({
  position: "fixed",
  left: 0,
  right: 0,
  height: "1px",
  background: vars.color.border.strong,
  pointerEvents: "none",
  zIndex: LAYER.guide,
  transition: transitions([["opacity", "instant"]]),
});

export const guideY = style({
  position: "fixed",
  top: 0,
  bottom: 0,
  width: "1px",
  background: vars.color.border.strong,
  pointerEvents: "none",
  zIndex: LAYER.guide,
  transition: transitions([["opacity", "instant"]]),
});

export const reticle = style({
  position: "fixed",
  pointerEvents: "none",
  zIndex: LAYER.reticle,
  transition: transitions([["opacity", "instant"]]),
});

export const selection = style({
  position: "fixed",
  border: `1.5px solid ${vars.color.accent.hover}`,
  background: "transparent",
  boxShadow: `0 0 0 1px ${vars.color.accent.selection}, 0 0 0 9999px ${vars.color.backdrop.subtle}`,
  pointerEvents: "none",
  zIndex: LAYER.selection,
});

const cornerBase = style({
  position: "absolute",
  width: CORNER_SIZE,
  height: CORNER_SIZE,
  borderColor: vars.color.accent.selection,
  borderStyle: "solid",
  borderWidth: 0,
});

export const cornerTl = style([
  cornerBase,
  {
    top: CORNER_OFFSET,
    left: CORNER_OFFSET,
    borderTopWidth: CORNER_STROKE,
    borderLeftWidth: CORNER_STROKE,
  },
]);
export const cornerTr = style([
  cornerBase,
  {
    top: CORNER_OFFSET,
    right: CORNER_OFFSET,
    borderTopWidth: CORNER_STROKE,
    borderRightWidth: CORNER_STROKE,
  },
]);
export const cornerBl = style([
  cornerBase,
  {
    bottom: CORNER_OFFSET,
    left: CORNER_OFFSET,
    borderBottomWidth: CORNER_STROKE,
    borderLeftWidth: CORNER_STROKE,
  },
]);
export const cornerBr = style([
  cornerBase,
  {
    bottom: CORNER_OFFSET,
    right: CORNER_OFFSET,
    borderBottomWidth: CORNER_STROKE,
    borderRightWidth: CORNER_STROKE,
  },
]);

export const sizeBadge = style({
  position: "absolute",
  right: 0,
  bottom: "-32px",
  background: vars.color.surface.base,
  border: `1px solid ${vars.color.border.base}`,
  color: vars.color.text.primary,
  fontFamily: vars.font.family.mono,
  fontSize: vars.font.size.sm,
  fontWeight: 500,
  lineHeight: 1,
  padding: "5px 9px",
  borderRadius: vars.radius.sm,
  whiteSpace: "nowrap",
});

export const sizeBadgeInside = style({
  bottom: "6px",
  right: "6px",
});

export const dock = style({
  position: "fixed",
  right: vars.layout.edge,
  bottom: `calc(${vars.layout.edge} + env(safe-area-inset-bottom, 0px))`,
  zIndex: LAYER.dock,
  cursor: "default",
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-end",
  gap: "8px",
  transition: transitions([
    ["opacity", "fast"],
    ["transform", "fast"],
  ]),
});

export const dockHidden = style({
  opacity: 0,
  transform: "translateY(4px)",
  pointerEvents: "none",
});

export const panel = style({
  display: "flex",
  flexDirection: "column",
  width: "min(258px, calc(100vw - 24px))",
  padding: "8px",
  borderRadius: vars.radius.lg,
  background: vars.color.surface.base,
  border: `1px solid ${vars.color.border.base}`,
  boxShadow: vars.shadow.lg,
  opacity: 0,
  visibility: "hidden",
  pointerEvents: "none",
  transform: "translateY(8px)",
  transition: transitions([
    ["opacity", "base", "out"],
    ["transform", "base", "out"],
    ["visibility", "base"],
  ]),
});

export const panelOpen = style({
  anchorName: DOCK_ANCHOR_NAME,
  opacity: 1,
  visibility: "visible",
  pointerEvents: "auto",
  transform: "translateY(0)",
});

export const pill = style({
  anchorName: DOCK_ANCHOR_NAME,
  display: "flex",
  alignItems: "center",
  gap: "6px",
  padding: "6px 8px",
  borderRadius: vars.radius.full,
  background: vars.color.surface.base,
  border: `1px solid ${vars.color.border.base}`,
  boxShadow: vars.shadow.md,
  transition: transitions([["border-color", "fast"]]),
});

export const pillOpen = style({
  anchorName: "none",
  borderColor: vars.color.border.strong,
});

export const modeBtn = style({
  display: "flex",
  alignItems: "center",
  gap: "9px",
  padding: "5px 10px",
  borderRadius: vars.radius.full,
  fontSize: vars.font.size.lg,
  fontWeight: 500,
  color: vars.color.text.primary,
  cursor: "pointer",
});

export const dirIcon = style({
  display: "flex",
  color: vars.color.text.secondary,
  transition: transitions([["transform", "slow", "out"]]),
});

export const summary = style({
  display: "inline-block",
  width: "46px",
  textAlign: "left",
});

export const chevron = style({
  display: "flex",
  color: vars.color.text.muted,
  transition: transitions([["transform", "base", "out"]]),
});

export const pillIconBtn = style({
  position: "relative",
  width: "34px",
  height: "34px",
  borderRadius: vars.radius.full,
  background: vars.color.tint.base,
  color: vars.color.text.secondary,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  transition: transitions([
    ["background-color", "fast"],
    ["color", "fast"],
  ]),
  ":hover": {
    background: vars.color.tint.strong,
    color: vars.color.text.primary,
  },
});

export const pillCloseBtn = style([
  pillIconBtn,
  {
    ":hover": {
      background: vars.color.danger.bg,
      color: vars.color.accent.hover,
    },
  },
]);

export const countDot = style({
  position: "absolute",
  top: "-2px",
  right: "-2px",
  minWidth: "17px",
  height: "17px",
  padding: "0 4px",
  borderRadius: vars.radius.full,
  background: vars.color.accent.solid,
  color: vars.color.text.inverse,
  fontSize: vars.font.size.xs,
  fontWeight: 700,
  lineHeight: "17px",
  textAlign: "center",
  fontVariantNumeric: "tabular-nums",
});
