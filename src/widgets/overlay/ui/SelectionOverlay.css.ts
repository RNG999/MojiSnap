import { style } from "@vanilla-extract/css";
import { backdropIn, vars } from "../../../shared/ui";

export const root = style({
  position: "fixed",
  inset: 0,
  zIndex: vars.zIndex.max,
  pointerEvents: "auto",
});

export const backdrop = style({
  position: "fixed",
  inset: 0,
  background: vars.color.backdrop,
  cursor: "crosshair",
  userSelect: "none",
  animation: `${backdropIn} 0.16s ease-out`,
  transition: "background-color 0.14s ease",
});

export const backdropDragging = style({
  background: "transparent",
});

export const guideX = style({
  position: "fixed",
  left: 0,
  right: 0,
  height: "1px",
  background: "rgba(255, 255, 255, 0.28)",
  pointerEvents: "none",
  zIndex: 1,
  transition: "opacity 0.1s ease",
});

export const guideY = style({
  position: "fixed",
  top: 0,
  bottom: 0,
  width: "1px",
  background: "rgba(255, 255, 255, 0.28)",
  pointerEvents: "none",
  zIndex: 1,
  transition: "opacity 0.1s ease",
});

export const selection = style({
  position: "fixed",
  border: "1.5px solid rgba(255, 255, 255, 0.94)",
  background: "transparent",
  boxShadow: "0 0 0 1px rgba(96, 165, 250, 0.9), 0 0 0 9999px rgba(10, 12, 16, 0.42)",
  pointerEvents: "none",
  zIndex: 2,
});

const cornerBase = style({
  position: "absolute",
  width: "10px",
  height: "10px",
  borderColor: vars.color.selectionBlue,
  borderStyle: "solid",
  borderWidth: 0,
});

export const cornerTl = style([
  cornerBase,
  { top: "-2px", left: "-2px", borderTopWidth: "2.5px", borderLeftWidth: "2.5px" },
]);
export const cornerTr = style([
  cornerBase,
  { top: "-2px", right: "-2px", borderTopWidth: "2.5px", borderRightWidth: "2.5px" },
]);
export const cornerBl = style([
  cornerBase,
  { bottom: "-2px", left: "-2px", borderBottomWidth: "2.5px", borderLeftWidth: "2.5px" },
]);
export const cornerBr = style([
  cornerBase,
  { bottom: "-2px", right: "-2px", borderBottomWidth: "2.5px", borderRightWidth: "2.5px" },
]);

export const sizeBadge = style({
  position: "absolute",
  right: 0,
  bottom: "-32px",
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  color: vars.color.textPrimary,
  fontFamily: vars.font.mono,
  fontSize: "12px",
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
  right: "20px",
  bottom: "20px",
  zIndex: 3,
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-end",
  gap: "8px",
  transition: "opacity 0.14s ease, transform 0.14s ease",
});

export const dockHidden = style({
  opacity: 0,
  transform: "translateY(4px)",
  pointerEvents: "none",
});

export const panel = style({
  display: "flex",
  flexDirection: "column",
  gap: "12px",
  width: "300px",
  padding: "14px",
  borderRadius: vars.radius.lg,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  boxShadow: vars.shadow.panel,
  opacity: 0,
  visibility: "hidden",
  pointerEvents: "none",
  transform: "translateY(8px)",
  transition: `opacity 0.18s ${vars.motion.easeOut}, transform 0.2s ${vars.motion.easeOut}, visibility 0.2s`,
});

export const panelOpen = style({
  opacity: 1,
  visibility: "visible",
  pointerEvents: "auto",
  transform: "translateY(0)",
});

export const row = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "10px",
});

export const rowLabel = style({
  color: vars.color.textMuted,
  fontSize: "12.5px",
  fontWeight: 600,
  flex: "0 0 36px",
});

export const seg = style({
  position: "relative",
  flex: 1,
  display: "flex",
  padding: "3px",
  borderRadius: vars.radius.md,
  background: vars.color.surfaceSubtle,
});

export const segThumb = style({
  position: "absolute",
  top: "3px",
  bottom: "3px",
  left: 0,
  borderRadius: vars.radius.sm,
  background: vars.color.accentSolid,
  pointerEvents: "none",
  zIndex: 0,
});

export const segThumbReady = style({
  transition: `transform 0.26s ${vars.motion.easeOut}, width 0.26s ${vars.motion.easeOut}`,
});

export const segBtn = style({
  position: "relative",
  zIndex: 1,
  flex: 1,
  padding: "8px 10px",
  borderRadius: vars.radius.sm,
  fontSize: "13px",
  fontWeight: 600,
  color: vars.color.textSecondary,
  cursor: "pointer",
  transition: "color 0.2s ease",
  ":hover": {
    color: vars.color.textPrimary,
  },
});

export const segBtnActive = style({
  color: vars.color.accentSolidText,
  ":hover": {
    color: vars.color.accentSolidText,
  },
});

export const panelFoot = style({
  display: "flex",
  justifyContent: "space-between",
  paddingTop: "10px",
  borderTop: `1px solid ${vars.color.borderSubtle}`,
  color: vars.color.textMuted,
  fontSize: "12px",
});

export const pill = style({
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "6px 8px 6px 16px",
  borderRadius: vars.radius.full,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  boxShadow: vars.shadow.dock,
  transition: "border-color 0.16s ease",
});

export const pillOpen = style({
  borderColor: vars.color.borderStrong,
});

export const modeBtn = style({
  display: "flex",
  alignItems: "center",
  gap: "9px",
  padding: "5px 8px 5px 2px",
  borderRadius: vars.radius.full,
  fontSize: "14px",
  fontWeight: 500,
  color: vars.color.textPrimary,
  cursor: "pointer",
});

export const dirIcon = style({
  display: "flex",
  color: vars.color.textSecondary,
  transition: `transform 0.28s ${vars.motion.easeOut}`,
});

export const summary = style({
  display: "inline-block",
  width: "46px",
  textAlign: "left",
});

export const chevron = style({
  display: "flex",
  color: vars.color.textMuted,
  transition: `transform 0.2s ${vars.motion.easeOut}`,
});

export const pillIconBtn = style({
  position: "relative",
  width: "34px",
  height: "34px",
  borderRadius: vars.radius.full,
  background: vars.color.surfaceSubtle,
  color: vars.color.textSecondary,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  transition: "background-color 0.14s ease, color 0.14s ease",
  ":hover": {
    background: "rgba(255, 255, 255, 0.16)",
    color: vars.color.textPrimary,
  },
});

export const pillCloseBtn = style([
  pillIconBtn,
  {
    ":hover": {
      background: vars.color.dangerBg,
      color: "#ffffff",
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
  background: vars.color.accentSolid,
  color: vars.color.accentSolidText,
  fontSize: "10.5px",
  fontWeight: 700,
  lineHeight: "17px",
  textAlign: "center",
  fontVariantNumeric: "tabular-nums",
});
