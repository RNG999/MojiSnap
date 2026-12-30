import type { MouseEvent, ReactNode } from "react";

export interface ToggleButtonProps {
  readonly "aria-label": string;
  /** Whether the button is on; a toggle button always states it (WAI-ARIA aria-pressed). */
  readonly pressed: boolean;
  readonly children: ReactNode;
  readonly title: string;
  readonly className: string;
  readonly onClick: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function ToggleButton({
  "aria-label": ariaLabel,
  pressed,
  children,
  title,
  className,
  onClick,
}: ToggleButtonProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={pressed}
      title={title}
      className={className}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
