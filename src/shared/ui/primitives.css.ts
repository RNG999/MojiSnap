import { style } from "@vanilla-extract/css";
import { animation, transitions } from "./motion";
import { ringSpin } from "./reset.css";
import { vars } from "./tokens.css";

export const thinScrollbar = style({
  scrollbarWidth: "thin",
  scrollbarColor: `${vars.color.tint.strong} transparent`,
});

export const progressRing = style({
  transform: "rotate(-90deg)",
});

export const progressRingIndeterminate = style({
  animation: animation(ringSpin, "spin", "linear", "infinite"),
});

export const progressRingFill = style({
  transition: transitions([["stroke-dashoffset", "fast", "out"]]),
});
