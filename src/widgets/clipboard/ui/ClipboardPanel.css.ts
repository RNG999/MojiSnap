import { style } from "@vanilla-extract/css";
import { backdropIn, ringSpin, vars } from "../../../shared/ui";

export const anchor = style({
  position: "fixed",
  right: "20px",
  bottom: "20px",
  zIndex: vars.zIndex.max,
  pointerEvents: "none",
  display: "flex",
  alignItems: "flex-end",
  gap: "10px",
});

export const previewPane = style({
  pointerEvents: "auto",
  width: "min(360px, calc(100vw - 446px))",
  minWidth: "240px",
  height: "min(560px, 76vh)",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  borderRadius: vars.radius.lg,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  boxShadow: vars.shadow.panel,
  color: vars.color.textPrimary,
  animation: `${backdropIn} 0.14s ease-out`,
});

export const previewBody = style({
  flex: 1,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  gap: "10px",
  padding: "12px",
  overflowY: "auto",
  scrollbarWidth: "thin",
  scrollbarColor: "rgba(255, 255, 255, 0.18) transparent",
});

export const panel = style({
  pointerEvents: "auto",
  width: "396px",
  height: "min(560px, 76vh)",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  borderRadius: vars.radius.lg,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  boxShadow: vars.shadow.panel,
  color: vars.color.textPrimary,
  opacity: 0,
  transform: "translateY(8px) scale(0.985)",
  transformOrigin: "bottom right",
  transition: `opacity 0.17s ${vars.motion.easeOut}, transform 0.17s ${vars.motion.easeOut}`,
});

export const panelVisible = style({
  opacity: 1,
  transform: "translateY(0) scale(1)",
});

export const head = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "8px",
  padding: "10px 12px 10px 14px",
  borderBottom: `1px solid ${vars.color.borderSubtle}`,
});

export const headLeft = style({
  display: "flex",
  alignItems: "center",
  gap: "8px",
  minWidth: 0,
});

export const headIcon = style({
  display: "flex",
  color: vars.color.textMuted,
  flexShrink: 0,
});

export const headTitle = style({
  fontSize: "13px",
  fontWeight: 600,
  letterSpacing: "0.01em",
  color: vars.color.textPrimary,
});

export const count = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: "22px",
  height: "20px",
  padding: "0 7px",
  borderRadius: vars.radius.full,
  background: "rgba(255, 255, 255, 0.12)",
  fontSize: "12px",
  fontWeight: 600,
  fontVariantNumeric: "tabular-nums",
  color: vars.color.textPrimary,
});

export const headRight = style({
  display: "flex",
  alignItems: "center",
  gap: "4px",
});

export const textBtn = style({
  borderRadius: vars.radius.sm,
  padding: "5px 8px",
  fontSize: "12px",
  fontWeight: 500,
  color: vars.color.textMuted,
  cursor: "pointer",
  transition: "background-color 0.12s ease, color 0.12s ease, opacity 0.12s ease",
  ":hover": {
    backgroundColor: vars.color.surfaceHover,
    color: vars.color.textPrimary,
  },
  ":disabled": {
    opacity: 0.32,
    cursor: "default",
    backgroundColor: "transparent",
    color: vars.color.textMuted,
  },
});

export const ocrBtn = style({
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  height: "28px",
  padding: "0 9px",
  borderRadius: vars.radius.sm,
  backgroundColor: "rgba(255, 255, 255, 0.08)",
  border: `1px solid ${vars.color.borderSubtle}`,
  fontSize: "12px",
  fontWeight: 600,
  color: vars.color.textPrimary,
  cursor: "pointer",
  transition: "background-color 0.12s ease, border-color 0.12s ease",
  ":hover": {
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    borderColor: vars.color.border,
  },
});

export const closeBtn = style({
  width: "28px",
  height: "28px",
  borderRadius: vars.radius.sm,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  color: vars.color.textMuted,
  cursor: "pointer",
  transition: "background-color 0.12s ease, color 0.12s ease",
  ":hover": {
    backgroundColor: vars.color.surfaceSubtle,
    color: vars.color.textPrimary,
  },
});

export const list = style({
  flex: 1,
  overflowY: "auto",
  scrollbarGutter: "stable",
  padding: "8px",
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  scrollbarWidth: "thin",
  scrollbarColor: "rgba(255, 255, 255, 0.18) transparent",
});

export const empty = style({
  padding: "40px 16px",
  textAlign: "center",
});

export const emptyTitle = style({
  fontSize: "13px",
  fontWeight: 500,
  color: vars.color.textMuted,
  marginBottom: "4px",
});

export const emptySub = style({
  fontSize: "11.5px",
  color: vars.color.textSubtle,
});

export const runningRow = style({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  padding: "9px 8px 9px 10px",
  borderRadius: vars.radius.md,
  background: "rgba(255, 255, 255, 0.035)",
  border: `1px solid ${vars.color.borderSubtle}`,
});

export const runningIconSlot = style({
  width: "20px",
  height: "20px",
  flex: "0 0 20px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
});

export const runningRing = style({
  transform: "rotate(-90deg)",
});

export const runningRingIndeterminate = style({
  animation: `${ringSpin} 1.2s linear infinite`,
});

export const runningRingFill = style({
  transition: "stroke-dashoffset 0.14s ease-out",
});

export const runningStatus = style({
  flex: 1,
  minWidth: 0,
  fontSize: "12.5px",
  color: vars.color.textSecondary,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

export const runningPct = style({
  fontSize: "11.5px",
  fontVariantNumeric: "tabular-nums",
  color: vars.color.textMuted,
  flexShrink: 0,
});

export const item = style({
  display: "flex",
  flexDirection: "column",
  borderRadius: vars.radius.md,
  border: "1px solid transparent",
  background: "transparent",
  transition:
    "background-color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease, transform 0.14s ease",
  ":hover": {
    background: vars.color.surfaceHover,
  },
});

export const itemSelected = style({
  background: vars.color.surfaceElevated,
  borderColor: vars.color.borderStrong,
  ":hover": {
    background: vars.color.surfaceElevated,
  },
});

export const itemRemoving = style({
  opacity: 0,
  transform: "translateX(8px)",
  pointerEvents: "none",
});

export const itemRow = style({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  padding: "8px 8px 8px 10px",
  cursor: "pointer",
  userSelect: "none",
});

export const orderBadge = style({
  width: "20px",
  height: "20px",
  flex: "0 0 20px",
  borderRadius: vars.radius.full,
  border: "1.5px solid rgba(255, 255, 255, 0.22)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: "11px",
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums",
  color: "transparent",
  transform: "scale(0.92)",
  transition: `background-color 0.15s ease, border-color 0.15s ease, transform 0.16s ${vars.motion.easeOut}`,
});

export const orderBadgeSelected = style({
  background: vars.color.accentSolid,
  borderColor: vars.color.accentSolid,
  color: vars.color.accentSolidText,
  transform: "scale(1)",
});

export const thumb = style({
  width: "52px",
  height: "36px",
  flex: "0 0 52px",
  borderRadius: "5px",
  objectFit: "cover",
  background: vars.color.surfaceHover,
  border: `1px solid ${vars.color.border}`,
  display: "block",
  cursor: "zoom-in",
  transition: "border-color 0.14s ease, transform 0.14s ease",
  ":hover": {
    borderColor: vars.color.borderStrong,
    transform: "scale(1.04)",
  },
});

export const itemBody = style({
  flex: 1,
  minWidth: 0,
});

export const snip = style({
  display: "flex",
  alignItems: "baseline",
  overflow: "hidden",
  whiteSpace: "nowrap",
  fontSize: "12.5px",
  lineHeight: 1.35,
  color: vars.color.textSecondary,
});

export const snipSelected = style({
  color: vars.color.textPrimary,
});

export const snipHead = style({
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
});

export const snipDots = style({
  flexShrink: 0,
  padding: "0 2px",
  color: vars.color.textSubtle,
});

export const snipTail = style({
  flexShrink: 0,
  color: vars.color.textMuted,
});

export const itemMeta = style({
  marginTop: "2px",
  fontSize: "11px",
  fontVariantNumeric: "tabular-nums",
  color: vars.color.textSubtle,
});

export const itemActions = style({
  display: "flex",
  alignItems: "center",
  gap: "2px",
  flexShrink: 0,
  opacity: 0.55,
  transition: "opacity 0.14s ease",
  selectors: {
    [`${item}:hover &`]: {
      opacity: 1,
    },
  },
});

export const itemActionsVisible = style({
  opacity: 1,
});

export const iconBtn = style({
  width: "28px",
  height: "28px",
  borderRadius: vars.radius.sm,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  color: vars.color.textMuted,
  cursor: "pointer",
  transition: "background-color 0.12s ease, color 0.12s ease",
  ":hover": {
    backgroundColor: vars.color.surfaceSubtle,
    color: vars.color.textPrimary,
  },
});

export const iconBtnActive = style([
  iconBtn,
  {
    backgroundColor: vars.color.surfaceSubtle,
    color: vars.color.textPrimary,
  },
]);

export const delBtn = style([
  iconBtn,
  {
    ":hover": {
      color: vars.color.danger,
    },
  },
]);

export const previewImg = style({
  display: "block",
  width: "100%",
  maxHeight: "220px",
  flexShrink: 0,
  objectFit: "contain",
  borderRadius: vars.radius.sm,
  background: vars.color.surfacePreview,
  border: `1px solid ${vars.color.border}`,
  cursor: "zoom-in",
  transition: "border-color 0.14s ease",
  ":hover": {
    borderColor: vars.color.borderStrong,
  },
});

export const lightboxBackdrop = style({
  position: "fixed",
  inset: 0,
  zIndex: vars.zIndex.max,
  pointerEvents: "auto",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "28px",
  background: "rgba(9, 10, 14, 0.78)",
  animation: `${backdropIn} 0.14s ease-out`,
  cursor: "zoom-out",
});

export const lightboxImg = style({
  maxWidth: "88vw",
  maxHeight: "84vh",
  objectFit: "contain",
  borderRadius: vars.radius.md,
  border: `1px solid ${vars.color.borderStrong}`,
  boxShadow: "0 24px 64px rgba(0, 0, 0, 0.65)",
  background: "#090a0e",
  cursor: "default",
});

export const lightboxClose = style({
  position: "fixed",
  top: "20px",
  right: "20px",
  width: "36px",
  height: "36px",
  borderRadius: vars.radius.full,
  background: vars.color.surface,
  border: `1px solid ${vars.color.border}`,
  color: vars.color.textPrimary,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  transition: "background-color 0.14s ease, border-color 0.14s ease",
  ":hover": {
    borderColor: vars.color.borderStrong,
    background: "#27272a",
  },
});

export const fullText = style({
  flex: 1,
  minHeight: "80px",
  overflowY: "auto",
  padding: "10px 12px",
  borderRadius: vars.radius.sm,
  background: "rgba(255, 255, 255, 0.04)",
  color: vars.color.textSecondary,
  fontSize: "12.5px",
  lineHeight: 1.6,
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  userSelect: "text",
  cursor: "text",
  scrollbarWidth: "thin",
  scrollbarColor: "rgba(255, 255, 255, 0.18) transparent",
});

export const foot = style({
  borderTop: `1px solid ${vars.color.borderSubtle}`,
  padding: "10px 12px",
  display: "flex",
  flexDirection: "column",
  gap: "10px",
});

export const sepRow = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "8px",
});

export const sepLabel = style({
  fontSize: "11.5px",
  fontWeight: 500,
  color: vars.color.textMuted,
});

export const sepGroup = style({
  position: "relative",
  display: "inline-flex",
  padding: "2px",
  borderRadius: vars.radius.md,
  background: vars.color.surfaceSubtle,
});

export const sepThumb = style({
  position: "absolute",
  top: "2px",
  bottom: "2px",
  left: 0,
  borderRadius: vars.radius.sm,
  background: vars.color.accentSolid,
  pointerEvents: "none",
  zIndex: 0,
});

export const sepThumbReady = style({
  transition: `transform 0.24s ${vars.motion.easeOut}, width 0.24s ${vars.motion.easeOut}`,
});

export const sepBtn = style({
  position: "relative",
  zIndex: 1,
  padding: "4px 12px",
  borderRadius: vars.radius.sm,
  fontSize: "11.5px",
  fontWeight: 600,
  color: vars.color.textMuted,
  cursor: "pointer",
  transition: "color 0.15s ease",
  ":hover": {
    color: vars.color.textPrimary,
  },
});

export const sepBtnActive = style({
  color: vars.color.accentSolidText,
  ":hover": {
    color: vars.color.accentSolidText,
  },
});

export const footActions = style({
  display: "flex",
  alignItems: "center",
  gap: "8px",
});

export const joinBtn = style({
  flex: 1,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  borderRadius: vars.radius.md,
  padding: "8px 12px",
  background: vars.color.accentSolid,
  color: vars.color.accentSolidText,
  fontSize: "12.5px",
  fontWeight: 600,
  cursor: "pointer",
  transition: "background-color 0.14s ease, color 0.14s ease, transform 0.08s ease",
  ":hover": {
    background: vars.color.accentSolidHover,
  },
  ":active": {
    transform: "scale(0.985)",
  },
  ":disabled": {
    background: vars.color.surfaceSubtle,
    color: vars.color.textSubtle,
    cursor: "default",
    transform: "none",
  },
});
