import type { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { when } from "../render";
import { Button } from "./Button";
import { Icon } from "./Icon";
import * as styles from "./SearchInput.css";

export interface SearchInputProps {
  readonly "aria-label": string;
  readonly value: string;
  readonly placeholder?: string;
  readonly shortcutHint?: string;
  readonly matchCountLabel?: string;
  readonly clearLabel?: string;
  readonly className?: string;
  readonly onChange: (value: string) => void;
  readonly onClear: () => void;
}

function renderTrailingAction(
  value: string,
  shortcutHint: string,
  clearLabel: string,
  onClear: () => void,
): ReactNode {
  if (value.length > 0) {
    return (
      <Button
        aria-label={clearLabel}
        title={`${clearLabel} (Esc)`}
        onClick={onClear}
        className={styles.clearBtn}
      >
        <Icon icon={X} size={13} />
      </Button>
    );
  }
  if (shortcutHint.length > 0) {
    return (
      <kbd className={styles.shortcut} aria-hidden="true">
        {shortcutHint}
      </kbd>
    );
  }
  return undefined;
}

export function SearchInput({
  "aria-label": ariaLabel,
  value,
  placeholder,
  shortcutHint = "",
  matchCountLabel = "",
  clearLabel = "検索をクリア",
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
        type="search"
        aria-label={ariaLabel}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        className={styles.input}
      />
      {when(matchCountLabel.length > 0, () => (
        <span className={styles.matchCount}>{matchCountLabel}</span>
      ))}
      {renderTrailingAction(value, shortcutHint, clearLabel, onClear)}
    </div>
  );
}
