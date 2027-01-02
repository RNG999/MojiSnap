import { ScanText } from "lucide-react";
import type { ReactNode } from "react";
import type { ClipItem } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import { matchKind, Maybe, type ClipId, type Dispatch } from "../../../shared/model";
import { Button, Icon } from "../../../shared/ui";
import { ClipCard } from "./ClipCard";
import * as styles from "./ClipPanel.css";
import { RunningJobRow } from "./RunningJobRow";
import type { ClipPanelMsg } from "../model/msg";

export type ClipListView =
  | { readonly kind: "empty" }
  | { readonly kind: "no-match" }
  | {
      readonly kind: "items";
      readonly visibleItems: readonly ClipItem[];
      readonly runningJobs: readonly RunningJob[];
    };

function ClipPanelEmpty({
  title,
  subtitle,
}: {
  readonly title: string;
  readonly subtitle: string;
}) {
  return (
    <div className={styles.empty}>
      <div className={styles.emptyTitle}>{title}</div>
      <div className={styles.emptySub}>{subtitle}</div>
    </div>
  );
}

/** Where the first clip will be: a row of the list's own shape that starts a selection. */
function FirstClipRow({ dispatch }: Pick<ClipListProps, "dispatch">) {
  return (
    <div className={styles.listInner}>
      <Button
        title="範囲を選択して文字を認識 (S / Alt+Shift+C)"
        aria-label="範囲を選んで文字を読み取る"
        onClick={() => dispatch({ kind: "StartOcr" })}
        className={styles.firstClipRow}
      >
        <span className={styles.runningIconSlot}>
          <Icon icon={ScanText} size={16} />
        </span>
        <span className={styles.firstClipText}>
          <span className={styles.snip}>範囲を選んで文字を読み取る</span>
          <span className={styles.itemMeta}>読み取った文字は、ここに並びます</span>
        </span>
        <kbd className={styles.hintKbd}>S</kbd>
      </Button>
    </div>
  );
}

interface ClipListProps {
  readonly view: ClipListView;
  readonly now: number;
  readonly orderMap: ReadonlyMap<ClipId, number>;
  readonly cursorId: Maybe<ClipId>;
  readonly previewItemId: Maybe<ClipId>;
  readonly removingSet: ReadonlySet<ClipId>;
  readonly copiedId: Maybe<ClipId>;
  readonly dispatch: Dispatch<ClipPanelMsg>;
}

export function ClipList({
  view,
  now,
  orderMap,
  cursorId,
  previewItemId,
  removingSet,
  copiedId,
  dispatch,
}: ClipListProps) {
  return matchKind<ClipListView, ReactNode>(view, {
    empty: () => <FirstClipRow dispatch={dispatch} />,
    "no-match": () => (
      <ClipPanelEmpty
        title="一致する履歴がありません"
        subtitle="別のキーワードやスペース区切りで試してください"
      />
    ),
    items: ({ visibleItems, runningJobs }) => (
      <div className={styles.listInner}>
        {visibleItems.map((item) => (
          <ClipCard
            dispatch={dispatch}
            key={item.id}
            item={item}
            now={now}
            order={orderMap.get(item.id) ?? 0}
            isAtCursor={Maybe.elem(cursorId, item.id)}
            isPreviewing={Maybe.elem(previewItemId, item.id)}
            isRemoving={removingSet.has(item.id)}
            isCopied={Maybe.elem(copiedId, item.id)}
          />
        ))}
        {runningJobs.map((job) => (
          <RunningJobRow dispatch={dispatch} key={job.id} job={job} />
        ))}
      </div>
    ),
  });
}
