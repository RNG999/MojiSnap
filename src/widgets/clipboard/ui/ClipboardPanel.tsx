import {
  filterClips,
  tokenizeSearchQuery,
  type ClipItem,
  type CopySepId,
} from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import {
  fromUndefined,
  maybe,
  nothing,
  type ClipId,
  type JobId,
  type Maybe,
} from "../../../shared/model";
import { SearchInput } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";
import { ClipCard } from "./ClipCard";
import { ClipboardFooter } from "./ClipboardFooter";
import { ClipboardHeader } from "./ClipboardHeader";
import { ImageLightbox } from "./ImageLightbox";
import { PreviewPane } from "./PreviewPane";
import { RunningJobRow } from "./RunningJobRow";

interface ClipboardPanelProps {
  readonly items: readonly ClipItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly copySepId: CopySepId;
  readonly now?: number;
  readonly visible?: boolean;
  readonly searchQuery?: string;
  readonly selectedIds?: readonly ClipId[];
  readonly previewId?: Maybe<ClipId>;
  readonly removingIds?: readonly ClipId[];
  readonly copiedId?: Maybe<ClipId>;
  readonly batchCopiedChars?: Maybe<number>;
  readonly zoomedThumbnail?: Maybe<string>;
  readonly onChangeCopySep: (id: CopySepId) => void;
  readonly onCancelJob: (jobId: JobId) => void;
  readonly onDeleteItem: (id: ClipId) => void;
  readonly onClearAll: () => void;
  readonly onStartOcr: () => void;
  readonly onClose: () => void;
  readonly onChangeSearch?: (query: string) => void;
  readonly onClearSearch?: () => void;
  readonly onToggleSelect?: (id: ClipId) => void;
  readonly onClearSelection?: () => void;
  readonly onTogglePreview?: (id: ClipId) => void;
  readonly onClosePreview?: () => void;
  readonly onCopyOne?: (item: ClipItem) => void;
  readonly onBatchCopy?: () => void;
  readonly onZoom?: (src: string) => void;
  readonly onCloseZoom?: () => void;
}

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

interface ClipboardListBodyProps {
  readonly totalCount: number;
  readonly visibleItems: readonly ClipItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly hasSearchTokens: boolean;
  readonly searchQuery: string;
  readonly now: number;
  readonly orderMap: ReadonlyMap<ClipId, number>;
  readonly previewItemId: string;
  readonly removingSet: ReadonlySet<ClipId>;
  readonly copiedIdValue: string;
  readonly onToggleSelect: (id: ClipId) => void;
  readonly onTogglePreview: (id: ClipId) => void;
  readonly onCopyOne: (item: ClipItem) => void;
  readonly onDeleteItem: (id: ClipId) => void;
  readonly onCancelJob: (jobId: JobId) => void;
  readonly onZoom: (src: string) => void;
}

function ClipboardListBody({
  totalCount,
  visibleItems,
  runningJobs,
  hasSearchTokens,
  searchQuery,
  now,
  orderMap,
  previewItemId,
  removingSet,
  copiedIdValue,
  onToggleSelect,
  onTogglePreview,
  onCopyOne,
  onDeleteItem,
  onCancelJob,
  onZoom,
}: ClipboardListBodyProps) {
  if (totalCount === 0 && runningJobs.length === 0) {
    return (
      <ClipboardEmpty
        title="まだ読み取った文字がありません"
        subtitle="画面から文字を読み取ると、ここに保存されます"
      />
    );
  }
  if (hasSearchTokens && visibleItems.length === 0) {
    return (
      <ClipboardEmpty
        title="一致する履歴がありません"
        subtitle="別のキーワードやスペース区切りで試してください"
      />
    );
  }
  return (
    <div className={styles.listInner}>
      {visibleItems.map((item) => (
        <ClipCard
          key={item.id}
          item={item}
          now={now > 0 ? now : item.createdAt}
          order={orderMap.get(item.id) ?? 0}
          searchQuery={searchQuery}
          isPreviewing={previewItemId === item.id}
          isRemoving={removingSet.has(item.id)}
          isCopied={copiedIdValue === item.id}
          onToggleSelect={onToggleSelect}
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
  );
}

function ClipboardSearchBar({
  visible,
  searchQuery,
  matchSummary,
  onChangeSearch,
  onClearSearch,
}: {
  readonly visible: boolean;
  readonly searchQuery: string;
  readonly matchSummary: string;
  readonly onChangeSearch: (query: string) => void;
  readonly onClearSearch: () => void;
}) {
  if (!visible) {
    return undefined;
  }
  return (
    <div className={styles.searchRow}>
      <SearchInput
        aria-label="クリップボードを検索"
        placeholder="履歴を検索… ( / )"
        value={searchQuery}
        matchSummary={matchSummary}
        onChange={onChangeSearch}
        onClear={onClearSearch}
      />
    </div>
  );
}

export function ClipboardPanel({
  items,
  runningJobs,
  copySepId,
  now = 0,
  visible = true,
  searchQuery = "",
  selectedIds = [],
  previewId = nothing(),
  removingIds = [],
  copiedId = nothing(),
  batchCopiedChars = nothing(),
  zoomedThumbnail = nothing(),
  onChangeCopySep,
  onCancelJob,
  onDeleteItem,
  onClearAll,
  onStartOcr,
  onClose,
  onChangeSearch,
  onClearSearch,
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
  const hasSearchTokens = tokenizeSearchQuery(searchQuery).length > 0;
  const visibleItems = hasSearchTokens ? filterClips(orderedItems, searchQuery) : orderedItems;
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
            searchQuery={searchQuery}
            isCopied={copiedIdValue === item.id}
            onCopy={(it) => onCopyOne?.(it)}
            onZoom={(src) => onZoom?.(src)}
            onClose={() => onClosePreview?.()}
          />
        ),
        previewItem,
      )}

      <div className={visible ? `${styles.panel} ${styles.panelVisible}` : styles.panel}>
        <ClipboardHeader
          totalCount={orderedItems.length}
          showClearAll={orderedItems.length > 0 && searchQuery.length === 0}
          onClearAll={onClearAll}
          onStartOcr={onStartOcr}
          onClose={onClose}
        />

        <ClipboardSearchBar
          visible={orderedItems.length > 0 || searchQuery.length > 0}
          searchQuery={searchQuery}
          matchSummary={hasSearchTokens ? `${visibleItems.length}件` : ""}
          onChangeSearch={(q) => onChangeSearch?.(q)}
          onClearSearch={() => onClearSearch?.()}
        />

        <div className={styles.list}>
          <ClipboardListBody
            totalCount={orderedItems.length}
            visibleItems={visibleItems}
            runningJobs={runningJobs}
            hasSearchTokens={hasSearchTokens}
            searchQuery={searchQuery}
            now={now}
            orderMap={orderMap}
            previewItemId={previewItemId}
            removingSet={removingSet}
            copiedIdValue={copiedIdValue}
            onToggleSelect={(id) => onToggleSelect?.(id)}
            onTogglePreview={(id) => onTogglePreview?.(id)}
            onCopyOne={(it) => onCopyOne?.(it)}
            onDeleteItem={onDeleteItem}
            onCancelJob={onCancelJob}
            onZoom={(src) => onZoom?.(src)}
          />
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
        zoomedThumbnail,
      )}
    </div>
  );
}
