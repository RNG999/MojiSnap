import { style } from "@vanilla-extract/css";
import { animation, backdropIn, thinScrollbar, transitions, vars } from "../../../shared/ui";

const MOBILE_BREAKPOINT = "screen and (max-width: 720px)";

export const anchor = style({
  position: "fixed",
  right: vars.layout.edge,
  bottom: `calc(${vars.layout.edge} + env(safe-area-inset-bottom, 0px))`,
  zIndex: vars.zIndex.max,
  pointerEvents: "none",
  display: "flex",
  alignItems: "flex-end",
  gap: "10px",
  "@media": {
    [MOBILE_BREAKPOINT]: {
      left: "12px",
      right: "12px",
      bottom: "max(12px, env(safe-area-inset-bottom, 12px))",
      flexDirection: "column",
      alignItems: "stretch",
    },
  },
});

export const previewPanel = style({
  pointerEvents: "auto",
  width: "min(360px, calc(100vw - 446px))",
  minWidth: "240px",
  height: "min(560px, 76dvh)",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  borderRadius: vars.radius.lg,
  background: vars.color.surface.base,
  border: `1px solid ${vars.color.border.base}`,
  boxShadow: vars.shadow.lg,
  color: vars.color.text.primary,
  animation: animation(backdropIn, "fast"),
  "@media": {
    [MOBILE_BREAKPOINT]: {
      width: "100%",
      minWidth: 0,
      height: "min(520px, 72dvh)",
    },
  },
});

export const previewBody = style([
  thinScrollbar,
  {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "12px",
    overflowY: "auto",
  },
]);

export const panel = style({
  position: "relative",
  pointerEvents: "auto",
  width: "min(396px, calc(100vw - 24px))",
  height: "min(560px, 76dvh)",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  borderRadius: vars.radius.lg,
  background: vars.color.surface.base,
  border: `1px solid ${vars.color.border.base}`,
  boxShadow: vars.shadow.lg,
  color: vars.color.text.primary,
  opacity: 0,
  transform: "translateY(8px) scale(0.985)",
  transformOrigin: "bottom right",
  transition: transitions([
    ["opacity", "base", "out"],
    ["transform", "base", "out"],
  ]),
  "@media": {
    [MOBILE_BREAKPOINT]: {
      width: "100%",
      height: "min(520px, 72dvh)",
      transformOrigin: "bottom center",
    },
  },
});

export const panelHiddenOnMobile = style({
  "@media": {
    [MOBILE_BREAKPOINT]: {
      display: "none",
    },
  },
});

export const panelVisible = style({
  opacity: 1,
  transform: "translateY(0) scale(1)",
  "@starting-style": {
    opacity: 0,
    transform: "translateY(8px) scale(0.985)",
  },
});

export const head = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "8px",
  minHeight: "49px",
  padding: "10px 12px 10px 14px",
  borderBottom: `1px solid ${vars.color.border.subtle}`,
});

export const searchRow = style({
  padding: "8px 12px",
  borderBottom: `1px solid ${vars.color.border.subtle}`,
});

export const highlight = style({
  background: vars.color.highlight.bg,
  color: vars.color.highlight.fg,
  borderRadius: vars.radius.xs,
  padding: "2px 3px 0",
  fontWeight: 600,
  boxDecorationBreak: "clone",
});

export const headLeft = style({
  display: "flex",
  alignItems: "center",
  gap: "8px",
  minWidth: 0,
});

export const headIcon = style({
  display: "flex",
  color: vars.color.text.muted,
  flexShrink: 0,
});

export const headTitle = style({
  fontSize: vars.font.size.md,
  fontWeight: 600,
  letterSpacing: "0.01em",
  color: vars.color.text.primary,
});

export const count = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: "22px",
  height: "20px",
  padding: "1px 7px 0",
  borderRadius: vars.radius.full,
  background: vars.color.tint.strong,
  fontSize: vars.font.size.sm,
  lineHeight: 1,
  fontWeight: 600,
  fontVariantNumeric: "tabular-nums",
  color: vars.color.text.primary,
});

export const headRight = style({
  display: "flex",
  alignItems: "center",
  gap: "4px",
});

export const textBtn = style({
  borderRadius: vars.radius.sm,
  padding: "5px 8px",
  fontSize: vars.font.size.sm,
  fontWeight: 500,
  color: vars.color.text.muted,
  cursor: "pointer",
  transition: transitions([
    ["background-color", "fast"],
    ["color", "fast"],
    ["opacity", "fast"],
  ]),
  ":hover": {
    backgroundColor: vars.color.tint.subtle,
    color: vars.color.text.primary,
  },
  ":disabled": {
    opacity: 0.32,
    cursor: "default",
    backgroundColor: "transparent",
    color: vars.color.text.muted,
  },
});

export const list = style([
  thinScrollbar,
  {
    flex: 1,
    overflowY: "auto",
    scrollbarGutter: "stable",
    display: "flex",
    flexDirection: "column-reverse",
  },
]);

export const listInner = style({
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  padding: "8px",
  marginBottom: "auto",
});

export const empty = style({
  flex: 1,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  padding: "24px 20px 40px",
  textAlign: "center",
});

export const emptyTitle = style({
  fontSize: vars.font.size.md,
  fontWeight: 500,
  color: vars.color.text.muted,
});

export const emptySub = style({
  fontSize: vars.font.size.xs,
  color: vars.color.text.subtle,
});

export const runningRow = style({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  padding: "9px 8px 9px 10px",
  borderRadius: vars.radius.md,
  background: vars.color.tint.subtle,
  border: `1px solid ${vars.color.border.subtle}`,
});

export const runningIconSlot = style({
  width: "22px",
  height: "22px",
  flex: "0 0 22px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
});

export const runningStatus = style({
  flex: 1,
  minWidth: 0,
  fontSize: vars.font.size.sm,
  color: vars.color.text.secondary,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

export const runningPct = style({
  fontSize: vars.font.size.xs,
  fontVariantNumeric: "tabular-nums",
  color: vars.color.text.muted,
  flexShrink: 0,
});

export const item = style({
  display: "flex",
  flexDirection: "column",
  borderRadius: vars.radius.md,
  border: "1px solid transparent",
  background: "transparent",
  scrollMarginBlock: "8px",
  transition: transitions([
    ["background-color", "instant", "out"],
    ["border-color", "instant", "out"],
    ["opacity", "fast"],
    ["transform", "fast"],
  ]),
  ":hover": {
    background: vars.color.tint.subtle,
  },
});

export const itemSelected = style({
  background: vars.color.tint.subtle,
  ":hover": {
    background: vars.color.tint.base,
  },
});

export const itemAtCursor = style({
  background: vars.color.tint.strong,
  borderColor: vars.color.border.subtle,
  ":hover": {
    background: vars.color.tint.strong,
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
  borderRadius: vars.radius.md,
  cursor: "pointer",
  userSelect: "none",
  outline: "none",
  ":focus-visible": {
    background: vars.color.tint.strong,
  },
});

export const orderBadge = style({
  width: "18px",
  height: "18px",
  flex: "0 0 18px",
  borderRadius: vars.radius.full,
  border: `1.5px solid ${vars.color.border.base}`,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: vars.font.size.xs,
  fontWeight: 600,
  lineHeight: 1,
  fontVariantNumeric: "tabular-nums",
  color: "transparent",
  cursor: "pointer",
  transition: transitions([
    ["background-color", "fast"],
    ["border-color", "fast"],
    ["transform", "instant"],
  ]),
  selectors: {
    [`${item}:hover &`]: {
      borderColor: vars.color.border.strong,
    },
  },
  ":hover": {
    borderColor: vars.color.accent.solid,
    background: vars.color.tint.base,
  },
  ":active": {
    transform: "scale(0.92)",
  },
});

export const orderBadgeSelected = style({
  background: vars.color.accent.solid,
  borderColor: vars.color.accent.solid,
  color: vars.color.text.inverse,
  selectors: {
    [`${item}:hover &`]: {
      borderColor: vars.color.accent.solid,
    },
  },
  ":hover": {
    background: vars.color.accent.hover,
    borderColor: vars.color.accent.hover,
    color: vars.color.text.inverse,
  },
});

export const thumb = style({
  width: "52px",
  height: "36px",
  flex: "0 0 52px",
  borderRadius: vars.radius.xs,
  objectFit: "cover",
  background: vars.color.tint.subtle,
  border: `1px solid ${vars.color.border.base}`,
  display: "block",
  cursor: "zoom-in",
  transition: transitions([
    ["border-color", "fast"],
    ["transform", "fast"],
  ]),
  ":hover": {
    borderColor: vars.color.border.strong,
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
  fontSize: vars.font.size.sm,
  lineHeight: 1.4,
  color: vars.color.text.secondary,
});

export const snipSelected = style({
  color: vars.color.text.primary,
});

export const snipHead = style({
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
});

export const snipDots = style({
  flexShrink: 0,
  padding: "0 2px",
  color: vars.color.text.subtle,
});

export const snipTail = style({
  flexShrink: 0,
  color: vars.color.text.muted,
});

export const itemMeta = style({
  marginTop: "2px",
  fontSize: vars.font.size.xs,
  fontVariantNumeric: "tabular-nums",
  color: vars.color.text.subtle,
});

export const itemActions = style({
  display: "flex",
  alignItems: "center",
  gap: "2px",
  flexShrink: 0,
  opacity: 0.55,
  transition: transitions([["opacity", "fast"]]),
  selectors: {
    [`${item}:hover &`]: {
      opacity: 1,
    },
  },
  "@media": {
    "(hover: none)": {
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
  color: vars.color.text.muted,
  cursor: "pointer",
  transition: transitions([
    ["background-color", "fast"],
    ["color", "fast"],
  ]),
  ":hover": {
    backgroundColor: vars.color.tint.base,
    color: vars.color.text.primary,
  },
});

export const iconBtnActive = style([
  iconBtn,
  {
    backgroundColor: vars.color.tint.base,
    color: vars.color.text.primary,
  },
]);

export const delBtn = style([
  iconBtn,
  {
    ":hover": {
      color: vars.color.danger.fg,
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
  background: vars.color.surface.scrim,
  border: `1px solid ${vars.color.border.base}`,
  cursor: "zoom-in",
  transition: transitions([["border-color", "fast"]]),
  ":hover": {
    borderColor: vars.color.border.strong,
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
  background: vars.color.backdrop.strong,
  animation: animation(backdropIn, "fast"),
  cursor: "zoom-out",
});

export const lightboxImg = style({
  maxWidth: "88vw",
  maxHeight: "84vh",
  objectFit: "contain",
  borderRadius: vars.radius.md,
  border: `1px solid ${vars.color.border.strong}`,
  boxShadow: vars.shadow.xl,
  background: vars.color.surface.deep,
  cursor: "default",
});

export const lightboxClose = style({
  position: "fixed",
  top: vars.layout.edge,
  right: vars.layout.edge,
  width: "36px",
  height: "36px",
  borderRadius: vars.radius.full,
  background: vars.color.surface.base,
  border: `1px solid ${vars.color.border.base}`,
  color: vars.color.text.primary,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  transition: transitions([
    ["background-color", "fast"],
    ["border-color", "fast"],
  ]),
  ":hover": {
    borderColor: vars.color.border.strong,
    background: vars.color.tint.strong,
  },
});

export const fullText = style([
  thinScrollbar,
  {
    flex: 1,
    minHeight: "80px",
    overflowY: "auto",
    padding: "10px 12px",
    borderRadius: vars.radius.sm,
    background: vars.color.tint.subtle,
    color: vars.color.text.secondary,
    fontSize: vars.font.size.sm,
    lineHeight: 1.6,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    userSelect: "text",
    cursor: "text",
  },
]);

export const footWrap = style({
  flexShrink: 0,
  borderTop: `1px solid ${vars.color.border.subtle}`,
});

export const footDrawer = style({
  display: "grid",
  gridTemplateRows: "0fr",
  opacity: 0,
  pointerEvents: "none",
  transition: transitions([["grid-template-rows", "base", "out"]]),
});

export const footDrawerOpen = style({
  gridTemplateRows: "1fr",
  opacity: 1,
  pointerEvents: "auto",
  transition: transitions([
    ["grid-template-rows", "base", "out"],
    ["opacity", "fast", "out"],
  ]),
});

export const footDrawerInner = style({
  overflow: "hidden",
  minHeight: 0,
});

export const footHint = style({
  padding: "8px 12px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "12px",
  fontSize: vars.font.size.xs,
  color: vars.color.text.subtle,
  userSelect: "none",
  "@media": {
    "(hover: none)": {
      display: "none",
    },
  },
});

export const hintItem = style({
  display: "inline-flex",
  alignItems: "center",
  gap: "4px",
  whiteSpace: "nowrap",
});

export const hintKbd = style({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: "18px",
  height: "18px",
  padding: "0 5px",
  borderRadius: vars.radius.xs,
  background: vars.color.tint.base,
  border: `1px solid ${vars.color.border.base}`,
  fontFamily: vars.font.family.mono,
  fontSize: vars.font.size.xs,
  lineHeight: 1,
  color: vars.color.text.secondary,
});

export const foot = style({
  padding: "10px 12px",
  display: "grid",
  gridTemplateColumns: "auto 1fr",
  alignItems: "center",
  columnGap: "10px",
  rowGap: "8px",
  background: vars.color.tint.subtle,
});

export const sepLabel = style({
  padding: "0 10px",
  fontSize: vars.font.size.xs,
  fontWeight: 500,
  color: vars.color.text.muted,
  whiteSpace: "nowrap",
});

export const clearSelBtn = style({
  borderRadius: vars.radius.md,
  padding: "8px 10px",
  color: vars.color.text.muted,
  fontSize: vars.font.size.xs,
  fontWeight: 500,
  cursor: "pointer",
  whiteSpace: "nowrap",
  textAlign: "left",
  transition: transitions([
    ["background-color", "fast"],
    ["color", "fast"],
  ]),
  ":hover": {
    backgroundColor: vars.color.tint.base,
    color: vars.color.text.primary,
  },
});

export const batchCopyBtn = style({
  width: "100%",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  borderRadius: vars.radius.md,
  padding: "8px 12px",
  background: vars.color.accent.solid,
  color: vars.color.text.inverse,
  fontSize: vars.font.size.sm,
  fontWeight: 600,
  cursor: "pointer",
  transition: transitions([
    ["background-color", "fast"],
    ["color", "fast"],
    ["transform", "instant"],
  ]),
  ":hover": {
    background: vars.color.accent.hover,
  },
  ":active": {
    transform: "scale(0.985)",
  },
  ":disabled": {
    background: vars.color.tint.base,
    color: vars.color.text.subtle,
    cursor: "default",
    transform: "none",
  },
});

export const editText = style([
  fullText,
  {
    width: "100%",
    resize: "none",
    border: "1px solid transparent",
    outline: "none",
    fontFamily: "inherit",
    color: vars.color.text.primary,
    transition: transitions([["border-color", "fast"]]),
    ":focus": {
      borderColor: vars.color.accent.focus,
    },
  },
]);

export const editedMark = style({
  padding: "2px 7px 1px",
  borderRadius: vars.radius.full,
  border: `1px solid ${vars.color.border.base}`,
  fontSize: vars.font.size.xs,
  lineHeight: 1.3,
  color: vars.color.text.muted,
  whiteSpace: "nowrap",
});

export const editFoot = style({
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: "8px",
  padding: "10px 12px",
  borderTop: `1px solid ${vars.color.border.subtle}`,
  background: vars.color.tint.subtle,
});

export const boxLabel = style({
  fontSize: vars.font.size.xs,
  fontWeight: 500,
  color: vars.color.text.muted,
  userSelect: "none",
});

export const latest = style({
  flexShrink: 0,
  display: "flex",
  flexDirection: "column",
  gap: "6px",
});

export const latestText = style([
  thinScrollbar,
  {
    maxHeight: "96px",
    overflowY: "auto",
    padding: "10px 12px",
    borderRadius: vars.radius.sm,
    border: `1px solid ${vars.color.accent.focus}`,
    background: vars.color.tint.subtle,
    color: vars.color.text.secondary,
    fontSize: vars.font.size.sm,
    lineHeight: 1.6,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    userSelect: "text",
    cursor: "text",
  },
]);

export const saveBtn = style([
  batchCopyBtn,
  {
    width: "auto",
    padding: "7px 16px",
  },
]);
