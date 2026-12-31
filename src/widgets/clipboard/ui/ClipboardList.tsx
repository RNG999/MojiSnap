import type { ReactNode } from "react";
import type { ClipItem } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import { matchKind, Maybe, type ClipId, type Dispatch } from "../../../shared/model";
import { ClipCard } from "./ClipCard";
import * as styles from "./ClipboardPanel.css";
import { RunningJobRow } from "./RunningJobRow";
import type { ClipboardMsg } from "../model/msg";

export type ClipboardListView =
  | { readonly kind: "empty" }
  | { readonly kind: "no-match" }
  | {
      readonly kind: "items";
      readonly visibleItems: readonly ClipItem[];
      readonly runningJobs: readonly RunningJob[];
    };

function ClipboardEmpty({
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

interface ClipboardListProps {
  readonly view: ClipboardListView;
  readonly now: number;
  readonly orderMap: ReadonlyMap<ClipId, number>;
  readonly focusedId: Maybe<ClipId>;
  readonly previewItemId: Maybe<ClipId>;
  readonly removingSet: ReadonlySet<ClipId>;
  readonly copiedId: Maybe<ClipId>;
  readonly dispatch: Dispatch<ClipboardMsg>;
}

export function ClipboardList({
  view,
  now,
  orderMap,
  focusedId,
  previewItemId,
  removingSet,
  copiedId,
  dispatch,
}: ClipboardListProps) {
  return matchKind<ClipboardListView, ReactNode>(view, {
    empty: () => (
      <ClipboardEmpty
        title="まだ読み取った文字がありません"
        subtitle="画面から文字を読み取ると、ここに保存されます"
      />
    ),
    "no-match": () => (
      <ClipboardEmpty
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
            now={now > 0 ? now : item.createdAt}
            order={orderMap.get(item.id) ?? 0}
            isFocused={Maybe.contains(focusedId, item.id)}
            isPreviewing={Maybe.contains(previewItemId, item.id)}
            isRemoving={removingSet.has(item.id)}
            isCopied={Maybe.contains(copiedId, item.id)}
          />
        ))}
        {runningJobs.map((job) => (
          <RunningJobRow dispatch={dispatch} key={job.id} job={job} />
        ))}
      </div>
    ),
  });
}
