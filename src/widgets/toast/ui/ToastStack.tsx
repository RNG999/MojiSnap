import type { ReactNode } from "react";
import { X } from "lucide-react";
import {
  fromNonEmpty,
  matchKind,
  maybe,
  nothing,
  type Maybe,
  type ToastItem,
} from "../../../shared/model";
import { Button, Icon, ProgressRing, vars, when } from "../../../shared/ui";
import * as styles from "./ToastStack.css";

interface ToastStackProps {
  readonly items: readonly ToastItem[];
  readonly hidden: boolean;
  readonly onCancel: (id: string) => void;
  readonly onClickOk: (id: string) => void;
}

function renderToastIcon(item: ToastItem): ReactNode {
  return matchKind<ToastItem, ReactNode>(item, {
    ok: () => (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path
          className={styles.checkPath}
          d="M2.8 7.3l2.7 2.7 5.7-5.8"
          stroke={vars.color.text.primary}
          strokeWidth={vars.icon.stroke.thin}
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
          stroke={vars.color.text.muted}
          strokeWidth={vars.icon.stroke.thin}
        />
      </svg>
    ),
    error: () => (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path
          d="M3.8 3.8l6.4 6.4M10.2 3.8l-6.4 6.4"
          stroke={vars.color.danger.fg}
          strokeWidth={vars.icon.stroke.thin}
          strokeLinecap="round"
        />
      </svg>
    ),
    progress: ({ progress }) => <ProgressRing progress={progress} size={14} />,
  });
}

function resolveMetaText(item: ToastItem): Maybe<string> {
  return matchKind<ToastItem, Maybe<string>>(item, {
    progress: ({ progress, meta }) => {
      const pct = Math.round(progress * 100);
      return fromNonEmpty(meta || (pct > 0 ? `${pct}%` : ""));
    },
    ok: ({ meta }) => fromNonEmpty(meta),
    cancel: () => nothing(),
    error: () => nothing(),
  });
}

function renderCancelButton(item: ToastItem, onCancel: (id: string) => void): ReactNode {
  return matchKind<ToastItem, ReactNode>(item, {
    progress: ({ id, cancellable }) =>
      when(cancellable, () => (
        <Button
          title="このOCRをキャンセル"
          aria-label="キャンセル"
          onClick={(e) => {
            e.stopPropagation();
            onCancel(id);
          }}
          className={styles.cancelBtn}
        >
          <Icon icon={X} size={14} />
        </Button>
      )),
    ok: () => undefined,
    cancel: () => undefined,
    error: () => undefined,
  });
}

export function ToastStack({ items, hidden, onCancel, onClickOk }: ToastStackProps) {
  if (items.length === 0) {
    return undefined;
  }

  return (
    <div className={hidden ? `${styles.stack} ${styles.stackHidden}` : styles.stack}>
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
            role="status"
            aria-label={item.message}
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
            {maybe(
              undefined,
              (text) => (
                <span className={styles.meta}>{text}</span>
              ),
              metaText,
            )}
            {renderCancelButton(item, onCancel)}
          </div>
        );
      })}
    </div>
  );
}
