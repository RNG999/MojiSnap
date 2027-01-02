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
  children,
}: {
  readonly title: string;
  readonly subtitle: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <div className={styles.emptyTitle}>{title}</div>
      <div className={styles.emptySub}>{subtitle}</div>
      {children}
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
    empty: () => (
      <ClipPanelEmpty
        title="読み取った文字がここに並びます"
        subtitle="画面の範囲を選ぶと、その中の文字を読み取ります"
      >
        <Button
          title="範囲を選択して文字を認識 (S / Alt+Shift+C)"
          aria-label="範囲を選んで読み取る"
          onClick={() => dispatch({ kind: "StartOcr" })}
          className={styles.emptyAction}
        >
          <Icon icon={ScanText} size={15} />
          <span>範囲を選んで読み取る</span>
          <kbd className={styles.emptyActionKbd}>S</kbd>
        </Button>
      </ClipPanelEmpty>
    ),
    "no-match": () => (
      <ClipPanelEmpty
        title="一致する履歴がありません"
        subtitle="別のキーワードやスペース区切りで試してください"
      >
        {undefined}
      </ClipPanelEmpty>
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
