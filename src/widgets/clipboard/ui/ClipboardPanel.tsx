import {
  filterClips,
  getVisibleClips,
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
import { ClipboardFooter } from "./ClipboardFooter";
import { ClipboardHeader } from "./ClipboardHeader";
import { ClipboardList } from "./ClipboardList";
import * as styles from "./ClipboardPanel.css";
import { ImageLightbox } from "./ImageLightbox";
import { PreviewPanel } from "./PreviewPanel";

interface ClipboardPanelProps {
  readonly items: readonly ClipItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly copySepId: CopySepId;
  readonly now?: number;
  readonly visible?: boolean;
  readonly searchQuery?: string;
  readonly focusedId?: Maybe<ClipId>;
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

function ClipboardSearchBar({
  visible,
  searchQuery,
  matchCountLabel,
  onChangeSearch,
  onClearSearch,
}: {
  readonly visible: boolean;
  readonly searchQuery: string;
  readonly matchCountLabel: string;
  readonly onChangeSearch: (query: string) => void;
  readonly onClearSearch: () => void;
}) {
  if (!visible) {
    return undefined;
  }
  return (
    <div className={styles.searchRow}>
      <SearchInput
        aria-label="読み取った文字を検索"
        placeholder="読み取った文字を検索…"
        shortcutHint="/"
        value={searchQuery}
        matchCountLabel={matchCountLabel}
        onChange={onChangeSearch}
        onClear={onClearSearch}
      />
    </div>
  );
}

function deriveClipboardView(
  items: readonly ClipItem[],
  searchQuery: string,
  selectedIds: readonly ClipId[],
  previewId: Maybe<ClipId>,
) {
  const orderedItems = getVisibleClips(items, "");
  const hasSearchTokens = tokenizeSearchQuery(searchQuery).length > 0;
  const visibleItems = hasSearchTokens ? filterClips(orderedItems, searchQuery) : orderedItems;
  const validIds = new Set(orderedItems.map((it) => it.id));
  const activeSelectedIds = selectedIds.filter((id) => validIds.has(id));
  const orderMap = new Map<ClipId, number>();
  activeSelectedIds.forEach((id, idx) => orderMap.set(id, idx + 1));
  const previewItem: Maybe<ClipItem> = maybe(
    nothing(),
    (id) => fromUndefined(orderedItems.find((it) => it.id === id)),
    previewId,
  );
  return { orderedItems, hasSearchTokens, visibleItems, activeSelectedIds, orderMap, previewItem };
}

function getPanelClass(visible: boolean, hasPreview: boolean): string {
  return [
    styles.panel,
    visible ? styles.panelVisible : "",
    hasPreview ? styles.panelHiddenOnMobile : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function ClipboardPanel({
  items,
  runningJobs,
  copySepId,
  now = 0,
  visible = true,
  searchQuery = "",
  focusedId = nothing(),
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
  const { orderedItems, hasSearchTokens, visibleItems, activeSelectedIds, orderMap, previewItem } =
    deriveClipboardView(items, searchQuery, selectedIds, previewId);
  const removingSet = new Set(removingIds);
  const focusedIdValue = maybe<ClipId, string>("", (id) => id, focusedId);
  const copiedIdValue = maybe<ClipId, string>("", (id) => id, copiedId);
  const previewItemId = maybe<ClipItem, string>("", (item) => item.id, previewItem);

  return (
    <div className={styles.anchor}>
      {maybe(
        undefined,
        (item) => (
          <PreviewPanel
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

      <div data-panel="clipboard" className={getPanelClass(visible, previewItem.kind === "just")}>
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
          matchCountLabel={hasSearchTokens ? `${visibleItems.length}件` : ""}
          onChangeSearch={(q) => onChangeSearch?.(q)}
          onClearSearch={() => onClearSearch?.()}
        />

        <div className={styles.list}>
          <ClipboardList
            totalCount={orderedItems.length}
            visibleItems={visibleItems}
            runningJobs={runningJobs}
            hasSearchTokens={hasSearchTokens}
            now={now}
            orderMap={orderMap}
            focusedIdValue={focusedIdValue}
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
