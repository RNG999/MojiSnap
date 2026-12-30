const MOTION_DURATION = {
  instant: "0.08s",
  fast: "0.14s",
  base: "0.18s",
  slow: "0.26s",
  spin: "1.2s",
} as const;

const MOTION_EASE = {
  base: "ease",
  out: "cubic-bezier(0.22, 1, 0.36, 1)",
  linear: "linear",
} as const;

export type TransitionProperty =
  | "opacity"
  | "transform"
  | "visibility"
  | "color"
  | "background-color"
  | "border-color"
  | "bottom"
  | "width"
  | "grid-template-rows"
  | "stroke-dashoffset";

export type MotionDuration = keyof typeof MOTION_DURATION;
export type MotionEase = keyof typeof MOTION_EASE;
export type AnimationIteration = "once" | "infinite";

export type TransitionSpec =
  | readonly [TransitionProperty, MotionDuration]
  | readonly [TransitionProperty, MotionDuration, MotionEase];

export function transitions(entries: readonly TransitionSpec[]): string {
  return entries
    .map(
      ([prop, duration, ease = "base"]) =>
        `${prop} ${MOTION_DURATION[duration]} ${MOTION_EASE[ease]}`,
    )
    .join(", ");
}

export function animation(
  keyframe: string,
  duration: MotionDuration,
  ease: MotionEase = "out",
  iteration: AnimationIteration = "once",
): string {
  const base = `${keyframe} ${MOTION_DURATION[duration]} ${MOTION_EASE[ease]}`;
  return iteration === "infinite" ? `${base} infinite` : base;
}
