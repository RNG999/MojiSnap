import { ClipboardList, ScanText, X } from "lucide-react";
import type { ClipItem, CopySepId } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import { CLIP_MAX_ITEMS } from "../../../shared/config";
import {
  fromUndefined,
  maybe,
  nothing,
  type ClipId,
  type JobId,
  type Maybe,
} from "../../../shared/model";
import { vars } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";
import { ClipCard } from "./ClipCard";
import { ImageLightbox } from "./ImageLightbox";
import { ClipboardFooter } from "./ClipboardFooter";
import { PreviewPane } from "./PreviewPane";
import { RunningJobRow } from "./RunningJobRow";

interface ClipboardPanelProps {
  readonly items: readonly ClipItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly copySepId: CopySepId;
  readonly now?: number;
  readonly visible?: boolean;
  readonly selectedIds?: readonly ClipId[];
  readonly previewId?: Maybe<ClipId>;
  readonly removingIds?: readonly ClipId[];
  readonly copiedId?: Maybe<ClipId>;
  readonly batchCopiedChars?: Maybe<number>;
  readonly zoomedImg?: Maybe<string>;
  readonly onChangeCopySep: (id: CopySepId) => void;
  readonly onCancelJob: (jobId: JobId) => void;
  readonly onDeleteItem: (id: ClipId) => void;
  readonly onClearAll: () => void;
  readonly onStartOcr: () => void;
  readonly onClose: () => void;
  readonly onToggleSelect?: (id: ClipId) => void;
  readonly onClearSelection?: () => void;
  readonly onTogglePreview?: (id: ClipId) => void;
  readonly onClosePreview?: () => void;
  readonly onCopyOne?: (item: ClipItem) => void;
  readonly onBatchCopy?: () => void;
  readonly onZoom?: (src: string) => void;
  readonly onCloseZoom?: () => void;
}

export function ClipboardPanel({
  items,
  runningJobs,
  copySepId,
  now = 0,
  visible = true,
  selectedIds = [],
  previewId = nothing(),
  removingIds = [],
  copiedId = nothing(),
  batchCopiedChars = nothing(),
  zoomedImg = nothing(),
  onChangeCopySep,
  onCancelJob,
  onDeleteItem,
  onClearAll,
  onStartOcr,
  onClose,
  onToggleSelect,
  onClearSelection,
  onTogglePreview,
  onClosePreview,
  onCopyOne,
  onBatchCopy,
  onZoom,
  onCloseZoom,
}: ClipboardPanelProps) {
  const orderedItems = items.toSorted((a, b) => a.createdAt - b.createdAt);
  const validIds = new Set(orderedItems.map((it) => it.id));
  const activeSelectedIds = selectedIds.filter((id) => validIds.has(id));
  const removingSet = new Set(removingIds);
  const orderMap = new Map<ClipId, number>();
  activeSelectedIds.forEach((id, idx) => orderMap.set(id, idx + 1));

  const previewItem: Maybe<ClipItem> = maybe(
    nothing(),
    (id) => fromUndefined(orderedItems.find((it) => it.id === id)),
    previewId,
  );
  const copiedIdValue = maybe<ClipId, string>("", (id) => id, copiedId);
  const previewItemId = maybe<ClipItem, string>("", (item) => item.id, previewItem);

  return (
    <div className={styles.anchor}>
      {maybe(
        undefined,
        (item) => (
          <PreviewPane
            item={item}
            isCopied={copiedIdValue === item.id}
            onCopy={(it) => onCopyOne?.(it)}
            onZoom={(src) => onZoom?.(src)}
            onClose={() => onClosePreview?.()}
          />
        ),
        previewItem,
      )}

      <div className={visible ? `${styles.panel} ${styles.panelVisible}` : styles.panel}>
        <div className={styles.head}>
          <div className={styles.headLeft}>
            <span className={styles.headIcon}>
              <ClipboardList size={16} strokeWidth={vars.icon.stroke.base} />
            </span>
            <span className={styles.headTitle}>クリップボード</span>
            <span
              className={styles.count}
              title={`最新${CLIP_MAX_ITEMS}件まで保存（古いものから自動で削除されます）`}
            >
              {orderedItems.length} / {CLIP_MAX_ITEMS}
            </span>
          </div>

          <div className={styles.headRight}>
            {orderedItems.length > 0 && (
              <button type="button" onClick={onClearAll} className={styles.textBtn}>
                すべて削除
              </button>
            )}
            <button
              type="button"
              title="範囲選択OCRを開始 (S / Alt+Shift+C)"
              aria-label="範囲選択OCRを開始"
              onClick={onStartOcr}
              className={styles.iconBtn}
            >
              <ScanText size={16} strokeWidth={vars.icon.stroke.base} />
            </button>
            <button
              type="button"
              title="閉じる (Esc)"
              aria-label="閉じる"
              onClick={onClose}
              className={styles.iconBtn}
            >
              <X size={16} strokeWidth={vars.icon.stroke.base} />
            </button>
          </div>
        </div>

        <div className={styles.list}>
          {orderedItems.length === 0 && runningJobs.length === 0 ? (
            <div className={styles.empty}>
              <div className={styles.emptyTitle}>まだ読み取った文字がありません</div>
              <div className={styles.emptySub}>画面から文字を読み取ると、ここに保存されます</div>
            </div>
          ) : (
            <div className={styles.listInner}>
              {orderedItems.map((item) => (
                <ClipCard
                  key={item.id}
                  item={item}
                  now={now > 0 ? now : item.createdAt}
                  order={orderMap.get(item.id) ?? 0}
                  isPreviewing={previewItemId === item.id}
                  isRemoving={removingSet.has(item.id)}
                  isCopied={copiedIdValue === item.id}
                  onToggleSelect={(id) => onToggleSelect?.(id)}
                  onTogglePreview={(id) => onTogglePreview?.(id)}
                  onCopy={(it) => onCopyOne?.(it)}
                  onDelete={onDeleteItem}
                  onZoom={(src) => onZoom?.(src)}
                />
              ))}
              {runningJobs.map((job) => (
                <RunningJobRow
                  key={job.id}
                  job={job}
                  onCancel={onCancelJob}
                  onZoom={(src) => onZoom?.(src)}
                />
              ))}
            </div>
          )}
        </div>

        <ClipboardFooter
          copySepId={copySepId}
          selectedCount={activeSelectedIds.length}
          batchCopiedChars={batchCopiedChars}
          onChangeCopySep={onChangeCopySep}
          onClearSelection={() => onClearSelection?.()}
          onBatchCopy={() => onBatchCopy?.()}
        />
      </div>

      {maybe(
        undefined,
        (src) => (
          <ImageLightbox src={src} onClose={() => onCloseZoom?.()} />
        ),
        zoomedImg,
      )}
    </div>
  );
}
