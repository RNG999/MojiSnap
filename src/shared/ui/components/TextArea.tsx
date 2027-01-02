export interface TextAreaProps {
  readonly "aria-label": string;
  readonly value: string;
  readonly className: string;
  readonly onChange: (value: string) => void;
}

/** A text box that takes the focus as soon as it is shown. */
export function TextArea({ "aria-label": ariaLabel, value, className, onChange }: TextAreaProps) {
  return (
    <textarea
      aria-label={ariaLabel}
      value={value}
      spellCheck={false}
      autoFocus
      onChange={(e) => onChange(e.target.value)}
      className={className}
    />
  );
}
