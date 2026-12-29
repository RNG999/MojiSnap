import { Button } from "./Button";
import * as styles from "./SegmentedControl.css";

export interface SegmentedOption<T extends string> {
  readonly id: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly ariaLabelPrefix: string;
  readonly size?: "sm" | "md";
  readonly stopPropagation?: boolean;
  readonly onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  ariaLabelPrefix,
  size = "md",
  stopPropagation = false,
  onChange,
}: SegmentedControlProps<T>) {
  const activeIdx = Math.max(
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
          width: `calc((100% - 2 * ${styles.segPadVar}) / ${options.length})`,
          transform: `translateX(${activeIdx * 100}%)`,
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
