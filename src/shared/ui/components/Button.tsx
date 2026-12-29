import type { MouseEvent, ReactNode } from "react";

export interface ButtonProps {
  readonly "aria-label": string;
  readonly "aria-pressed"?: boolean;
  readonly children: ReactNode;
  readonly type?: "button" | "submit" | "reset";
  readonly title?: string;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function Button({
  "aria-label": ariaLabel,
  "aria-pressed": ariaPressed,
  children,
  type = "button",
  title,
  disabled,
  className,
  onClick,
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      title={title}
      disabled={disabled}
      className={className}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
