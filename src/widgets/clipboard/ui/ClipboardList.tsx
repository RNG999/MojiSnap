import type { ReactNode } from "react";
import type { ClipItem } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import { matchKind, Maybe, type ClipId, type JobId } from "../../../shared/model";
import { ClipCard } from "./ClipCard";
import * as styles from "./ClipboardPanel.css";
import { RunningJobRow } from "./RunningJobRow";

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
  readonly onToggleSelect: (id: ClipId) => void;
  readonly onFocusItem: (id: ClipId) => void;
  readonly onTogglePreview: (id: ClipId) => void;
  readonly onCopyOne: (item: ClipItem) => void;
  readonly onDeleteItem: (id: ClipId) => void;
  readonly onCancelJob: (jobId: JobId) => void;
  readonly onZoom: (src: string) => void;
}

export function ClipboardList({
  view,
  now,
  orderMap,
  focusedId,
  previewItemId,
  removingSet,
  copiedId,
  onToggleSelect,
  onFocusItem,
  onTogglePreview,
  onCopyOne,
  onDeleteItem,
  onCancelJob,
  onZoom,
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
            key={item.id}
            item={item}
            now={now > 0 ? now : item.createdAt}
            order={orderMap.get(item.id) ?? 0}
            isFocused={Maybe.contains(focusedId, item.id)}
            isPreviewing={Maybe.contains(previewItemId, item.id)}
            isRemoving={removingSet.has(item.id)}
            isCopied={Maybe.contains(copiedId, item.id)}
            onToggleSelect={onToggleSelect}
            onFocus={onFocusItem}
            onTogglePreview={onTogglePreview}
            onCopy={onCopyOne}
            onDelete={onDeleteItem}
            onZoom={onZoom}
          />
        ))}
        {runningJobs.map((job) => (
          <RunningJobRow key={job.id} job={job} onCancel={onCancelJob} onZoom={onZoom} />
        ))}
      </div>
    ),
  });
}
