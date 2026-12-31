import type { ReactNode } from "react";
import { X } from "lucide-react";
import {
  just,
  matchKind,
  maybe,
  nothing,
  type Dispatch,
  type Maybe,
  type ToastItem,
} from "../../../shared/model";
import { Button, Icon, ProgressRing, vars, when } from "../../../shared/ui";
import * as styles from "./ToastStack.css";

export type ToastMsg =
  | { readonly kind: "Cancel"; readonly id: string }
  | { readonly kind: "ClickOk"; readonly id: string };

export interface ToastStackProps {
  readonly items: readonly ToastItem[];
  readonly hidden: boolean;
}

interface Wired {
  readonly shown: ToastStackProps;
  readonly dispatch: Dispatch<ToastMsg>;
}

interface CancelButtonProps {
  readonly item: ToastItem;
  readonly dispatch: Dispatch<ToastMsg>;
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
      return maybe<string, Maybe<string>>(pct > 0 ? just(`${pct}%`) : nothing(), just, meta);
    },
    ok: ({ meta }) => meta,
    cancel: () => nothing(),
    error: () => nothing(),
  });
}

function CancelButton({ item, dispatch }: CancelButtonProps): ReactNode {
  return matchKind<ToastItem, ReactNode>(item, {
    progress: ({ id, cancellable }) =>
      when(cancellable, () => (
        <Button
          title="このOCRをキャンセル"
          aria-label="キャンセル"
          onClick={(e) => {
            e.stopPropagation();
            dispatch({ kind: "Cancel", id });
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

export function ToastStack({ shown, dispatch }: Wired) {
  const { items, hidden } = shown;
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
                dispatch({ kind: "ClickOk", id: item.id });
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
            <CancelButton item={item} dispatch={dispatch} />
          </div>
        );
      })}
    </div>
  );
}
