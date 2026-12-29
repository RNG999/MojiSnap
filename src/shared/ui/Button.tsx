import type { MouseEvent, ReactNode } from "react";

export interface ButtonProps {
  readonly "aria-label": string;
  readonly children: ReactNode;
  readonly type?: "button" | "submit" | "reset";
  readonly title?: string;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function Button({
  "aria-label": ariaLabel,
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
      title={title}
      disabled={disabled}
      className={className}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
