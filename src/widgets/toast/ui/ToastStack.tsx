import { X } from "lucide-react";
import type { ToastItem } from "../../../entities/ocr";
import * as styles from "./ToastStack.css";

interface ToastStackProps {
  readonly items: readonly ToastItem[];
  readonly hidden: boolean;
  readonly onCancel: (id: string) => void;
  readonly onClickOk: (id: string) => void;
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 5.5;

export function ToastStack({ items, hidden, onCancel, onClickOk }: ToastStackProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className={hidden ? `${styles.stack} ${styles.stackHidden}` : styles.stack}>
      {items.map((item) => {
        const isClickable = item.tone === "ok";
        const clamped =
          typeof item.progress === "number" ? Math.max(0, Math.min(1, item.progress)) : 0;
        const pct = Math.round(clamped * 100);
        const metaText =
          item.tone === "info" && typeof item.progress === "number"
            ? item.meta || (pct > 0 ? `${pct}%` : "")
            : item.meta;

        const classes = [
          styles.toast,
          isClickable ? styles.toastClickable : "",
          item.leaving ? styles.toastLeaving : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <div
            key={item.id}
            onClick={() => {
              if (isClickable) {
                onClickOk(item.id);
              }
            }}
            title={isClickable ? "クリックしてクリップボード履歴を開く" : ""}
            className={classes}
          >
            <span className={styles.iconSlot}>
              {item.tone === "ok" ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path
                    className={styles.checkPath}
                    d="M2.8 7.3l2.7 2.7 5.7-5.8"
                    stroke="#e4e4e7"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : item.tone === "cancel" ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <rect
                    x="3.75"
                    y="3.75"
                    width="6.5"
                    height="6.5"
                    rx="1.6"
                    stroke="#a1a1aa"
                    strokeWidth="1.5"
                  />
                </svg>
              ) : item.tone === "error" ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path
                    d="M3.8 3.8l6.4 6.4M10.2 3.8l-6.4 6.4"
                    stroke="#f87171"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <svg
                  className={
                    clamped > 0 ? styles.ring : `${styles.ring} ${styles.ringIndeterminate}`
                  }
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                >
                  <circle cx="7" cy="7" r="5.5" stroke="rgba(255,255,255,0.18)" strokeWidth="1.6" />
                  <circle
                    className={styles.ringFill}
                    cx="7"
                    cy="7"
                    r="5.5"
                    stroke="#e4e4e7"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE.toFixed(2)}
                    strokeDashoffset={(
                      RING_CIRCUMFERENCE * (clamped > 0 ? 1 - clamped : 0.72)
                    ).toFixed(2)}
                  />
                </svg>
              )}
            </span>

            <span className={styles.msg}>{item.message}</span>

            {metaText && <span className={styles.meta}>{metaText}</span>}

            {item.cancellable && (
              <button
                type="button"
                title="このOCRをキャンセル"
                aria-label="キャンセル"
                onClick={(e) => {
                  e.stopPropagation();
                  onCancel(item.id);
                }}
                className={styles.cancelBtn}
              >
                <X size={14} strokeWidth={2} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
