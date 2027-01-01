import { Button } from "./Button";
import * as styles from "./ToggleGroup.css";

export interface ToggleOption<T extends string> {
  readonly id: T;
  readonly label: string;
}

export interface ToggleGroupProps<T extends string> {
  readonly options: readonly ToggleOption<T>[];
  readonly value: T;
  readonly ariaLabelPrefix: string;
  readonly size?: "sm" | "md";
  readonly stopPropagation?: boolean;
  readonly onChange: (value: T) => void;
}

export function ToggleGroup<T extends string>({
  options,
  value,
  ariaLabelPrefix,
  size = "md",
  stopPropagation = false,
  onChange,
}: ToggleGroupProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.id === value),
  );
  const trackClass = size === "sm" ? styles.trackSm : styles.trackMd;
  const itemClass = size === "sm" ? styles.itemSm : styles.itemMd;

  return (
    <div className={trackClass}>
      <div
        className={styles.thumb}
        style={{
          width: `calc((100% - 2 * ${styles.togglePadVar}) / ${options.length})`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <Button
            key={opt.id}
            aria-label={`${ariaLabelPrefix}: ${opt.label}`}
            onClick={(e) => {
              if (stopPropagation) {
                e.stopPropagation();
              }
              onChange(opt.id);
            }}
            className={active ? `${itemClass} ${styles.itemActive}` : itemClass}
          >
            {opt.label}
          </Button>
        );
      })}
    </div>
  );
}
