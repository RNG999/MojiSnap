import { Search, X } from "lucide-react";
import type { Ref } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import * as styles from "./SearchInput.css";

export interface SearchInputProps {
  readonly "aria-label": string;
  readonly value: string;
  readonly placeholder?: string;
  readonly matchSummary?: string;
  readonly clearLabel?: string;
  readonly inputRef?: Ref<HTMLInputElement>;
  readonly className?: string;
  readonly onChange: (value: string) => void;
  readonly onClear: () => void;
}

export function SearchInput({
  "aria-label": ariaLabel,
  value,
  placeholder,
  matchSummary,
  clearLabel = "検索をクリア",
  inputRef,
  className,
  onChange,
  onClear,
}: SearchInputProps) {
  return (
    <div className={className ? `${styles.root} ${className}` : styles.root}>
      <span className={styles.icon} aria-hidden="true">
        <Icon icon={Search} size={14} />
      </span>
      <input
        ref={inputRef}
        type="search"
        aria-label={ariaLabel}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        className={styles.input}
      />
      {matchSummary && <span className={styles.summary}>{matchSummary}</span>}
      {value.length > 0 && (
        <Button
          aria-label={clearLabel}
          title={`${clearLabel} (Esc)`}
          onClick={onClear}
          className={styles.clearBtn}
        >
          <Icon icon={X} size={13} />
        </Button>
      )}
    </div>
  );
}
