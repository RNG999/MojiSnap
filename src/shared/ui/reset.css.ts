import { globalStyle, keyframes } from "@vanilla-extract/css";
import { vars } from "./tokens.css";

globalStyle(":host", {
  all: "initial",
  fontFamily: vars.font.sans,
  WebkitFontSmoothing: "antialiased",
  color: vars.color.textPrimary,
});

globalStyle("*, *::before, *::after", {
  boxSizing: "border-box",
});

globalStyle("button", {
  fontFamily: "inherit",
  border: "none",
  background: "transparent",
  padding: 0,
  margin: 0,
  color: "inherit",
});

globalStyle("button:focus", {
  outline: "none",
});

globalStyle("button:focus-visible", {
  outline: "2px solid rgba(96, 165, 250, 0.85)",
  outlineOffset: "2px",
});

export const backdropIn = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

export const panelIn = keyframes({
  from: { opacity: 0, transform: "translateY(8px) scale(0.985)" },
  to: { opacity: 1, transform: "translateY(0) scale(1)" },
});

export const toastIn = keyframes({
  from: { opacity: 0, transform: "translateY(6px)" },
  to: { opacity: 1, transform: "translateY(0)" },
});

export const ringSpin = keyframes({
  from: { transform: "rotate(-90deg)" },
  to: { transform: "rotate(270deg)" },
});

export const checkDraw = keyframes({
  from: { strokeDashoffset: 14 },
  to: { strokeDashoffset: 0 },
});

export const summaryPop = keyframes({
  "0%": { opacity: 0, transform: "translateY(4px)" },
  "100%": { opacity: 1, transform: "translateY(0)" },
});
