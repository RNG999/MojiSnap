import { style } from "@vanilla-extract/css";
import { DOCK_ANCHOR_NAME } from "../../../shared/config";
import { animation, checkDraw, toastIn, transitions, vars } from "../../../shared/ui";

export const stack = style({
  position: "fixed",
  positionAnchor: DOCK_ANCHOR_NAME,
  right: vars.layout.edge,
  bottom: "calc(anchor(top, 8px) + 12px)",
  zIndex: vars.zIndex.max,
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-end",
  gap: "6px",
  pointerEvents: "none",
  transition: transitions([["bottom", "base", "out"]]),
});

export const stackHidden = style({
  visibility: "hidden",
});

export const toast = style({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  width: "min(260px, calc(100vw - 24px))",
  padding: "10px 14px",
  borderRadius: vars.radius.md,
  background: vars.color.surface.base,
  border: `1px solid ${vars.color.border.base}`,
  color: vars.color.text.primary,
  fontSize: vars.font.size.md,
  fontWeight: 500,
  lineHeight: 1.3,
  boxShadow: vars.shadow.sm,
  opacity: 1,
  transform: "translateY(0)",
  animation: animation(toastIn, "base"),
  transition: transitions([
    ["opacity", "fast"],
    ["transform", "fast"],
    ["border-color", "fast"],
  ]),
});

export const toastClickable = style({
  pointerEvents: "auto",
  cursor: "pointer",
  ":hover": {
    borderColor: vars.color.border.strong,
  },
});

export const toastLeaving = style({
  opacity: 0,
  transform: "translateY(3px)",
});

export const iconSlot = style({
  width: "16px",
  height: "16px",
  flex: "0 0 16px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
});

export const checkPath = style({
  strokeDasharray: 14,
  strokeDashoffset: 0,
  animation: animation(checkDraw, "base"),
});

export const msg = style({
  flex: 1,
  minWidth: 0,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

export const meta = style({
  color: vars.color.text.muted,
  fontSize: vars.font.size.xs,
  fontVariantNumeric: "tabular-nums",
  textAlign: "right",
  whiteSpace: "nowrap",
  flexShrink: 0,
});

export const cancelBtn = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "24px",
  height: "24px",
  marginRight: "-4px",
  borderRadius: vars.radius.xs,
  color: vars.color.text.muted,
  cursor: "pointer",
  pointerEvents: "auto",
  flexShrink: 0,
  transition: transitions([
    ["background-color", "fast"],
    ["color", "fast"],
  ]),
  ":hover": {
    backgroundColor: vars.color.tint.base,
    color: vars.color.text.primary,
  },
});
