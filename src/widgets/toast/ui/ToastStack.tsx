import type { ReactNode } from "react";
import { X } from "lucide-react";
import { matchKind } from "../../../shared/model";
import type { ToastItem } from "../model/types";
import * as styles from "./ToastStack.css";

export type ToastOffset = "none" | "pill" | "panel";

interface ToastStackProps {
  readonly items: readonly ToastItem[];
  readonly hidden: boolean;
  readonly offset?: ToastOffset;
  readonly onCancel: (id: string) => void;
  readonly onClickOk: (id: string) => void;
}

const OFFSET_CLASS: Readonly<Record<ToastOffset, string>> = {
  none: "",
  pill: styles.stackAbovePill,
  panel: styles.stackAbovePanel,
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 5.5;

function renderToastIcon(item: ToastItem): ReactNode {
  return matchKind<ToastItem, ReactNode>(item, {
    ok: () => (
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
    ),
    cancel: () => (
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
    ),
    error: () => (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path
          d="M3.8 3.8l6.4 6.4M10.2 3.8l-6.4 6.4"
          stroke="#f87171"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    ),
    progress: ({ progress }) => (
      <svg
        className={progress > 0 ? styles.ring : `${styles.ring} ${styles.ringIndeterminate}`}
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
          strokeDashoffset={(RING_CIRCUMFERENCE * (progress > 0 ? 1 - progress : 0.72)).toFixed(2)}
        />
      </svg>
    ),
  });
}

function resolveMetaText(item: ToastItem): string {
  return matchKind(item, {
    progress: ({ progress, meta }) => {
      const pct = Math.round(progress * 100);
      return meta || (pct > 0 ? `${pct}%` : "");
    },
    ok: ({ meta }) => meta,
    cancel: () => "",
    error: () => "",
  });
}

export function ToastStack({
  items,
  hidden,
  offset = "none",
  onCancel,
  onClickOk,
}: ToastStackProps) {
  if (items.length === 0) {
    return undefined;
  }

  const stackClass = [styles.stack, OFFSET_CLASS[offset], hidden ? styles.stackHidden : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={stackClass}>
      {items.map((item) => {
        const isClickable = item.kind === "ok";
        const metaText = resolveMetaText(item);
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
            title={isClickable ? "クリックしてクリップボードを開く" : ""}
            className={classes}
          >
            <span className={styles.iconSlot}>{renderToastIcon(item)}</span>
            <span className={styles.msg}>{item.message}</span>
            {metaText && <span className={styles.meta}>{metaText}</span>}
            {item.kind === "progress" && item.cancellable && (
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
