import { style } from "@vanilla-extract/css";
import { checkDraw, ringSpin, toastIn, vars } from "../../../shared/ui";

export const stack = style({
  position: "fixed",
  right: "20px",
  bottom: "20px",
  zIndex: vars.zIndex.max,
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-end",
  gap: "6px",
  pointerEvents: "none",
  transition: `bottom 0.2s ${vars.motion.easeOut}`,
});

export const stackAbovePill = style({
  bottom: "80px",
});

export const stackAbovePanel = style({
  bottom: "148px",
});

export const stackHidden = style({
  visibility: "hidden",
});

export const toast = style({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  width: "260px",
  padding: "10px 14px",
  borderRadius: vars.radius.md,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  color: vars.color.textPrimary,
  fontSize: "13.5px",
  fontWeight: 500,
  lineHeight: 1.3,
  boxShadow: vars.shadow.toast,
  opacity: 1,
  transform: "translateY(0)",
  animation: `${toastIn} 0.16s ${vars.motion.easeOut}`,
  transition: "opacity 0.16s ease, transform 0.16s ease, border-color 0.14s ease",
});

export const toastClickable = style({
  pointerEvents: "auto",
  cursor: "pointer",
  ":hover": {
    borderColor: vars.color.borderStrong,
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

export const ring = style({
  transform: "rotate(-90deg)",
});

export const ringIndeterminate = style({
  animation: `${ringSpin} 1.2s linear infinite`,
});

export const ringFill = style({
  transition: "stroke-dashoffset 0.14s ease-out",
});

export const checkPath = style({
  strokeDasharray: 14,
  strokeDashoffset: 0,
  animation: `${checkDraw} 0.18s ease-out`,
});

export const msg = style({
  flex: 1,
  minWidth: 0,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

export const meta = style({
  color: vars.color.textMuted,
  fontSize: "11.5px",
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
  color: vars.color.textMuted,
  cursor: "pointer",
  pointerEvents: "auto",
  flexShrink: 0,
  transition: "background-color 0.12s ease, color 0.12s ease",
  ":hover": {
    backgroundColor: vars.color.surfaceSubtle,
    color: vars.color.textPrimary,
  },
});
