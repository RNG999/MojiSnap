import { progressRing, progressRingFill, progressRingIndeterminate } from "../primitives.css";
import { vars } from "../tokens.css";

const RING_CIRCUMFERENCE = 2 * Math.PI * 5.5;

interface ProgressRingProps {
  readonly progress: number;
  readonly size: number;
}

export function ProgressRing({ progress, size }: ProgressRingProps) {
  const offset = RING_CIRCUMFERENCE * (progress > 0 ? 1 - progress : 0.72);
  return (
    <svg
      className={progress > 0 ? progressRing : `${progressRing} ${progressRingIndeterminate}`}
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
    >
      <circle
        cx="7"
        cy="7"
        r="5.5"
        stroke={vars.color.tint.strong}
        strokeWidth={vars.icon.stroke.thin}
      />
      <circle
        className={progressRingFill}
        cx="7"
        cy="7"
        r="5.5"
        stroke={vars.color.text.primary}
        strokeWidth={vars.icon.stroke.thin}
        strokeLinecap="round"
        strokeDasharray={RING_CIRCUMFERENCE.toFixed(2)}
        strokeDashoffset={offset.toFixed(2)}
      />
    </svg>
  );
}
