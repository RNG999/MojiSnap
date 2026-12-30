import type { MouseEvent, ReactNode } from "react";

export interface ButtonProps {
  readonly "aria-label": string;
  readonly children: ReactNode;
  readonly type?: "button" | "submit" | "reset";
  /** Tooltip text; empty for a button whose visible label already says it. */
  readonly title?: string;
  readonly disabled?: boolean;
  readonly className: string;
  readonly onClick: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function Button({
  "aria-label": ariaLabel,
  children,
  type = "button",
  title = "",
  disabled = false,
  className,
  onClick,
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      title={title || undefined}
      disabled={disabled}
      className={className}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
