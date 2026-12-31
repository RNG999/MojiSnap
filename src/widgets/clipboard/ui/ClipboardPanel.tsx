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
  just,
  Maybe,
  maybe,
  nothing,
  type ClipId,
  type Dispatch,
  type JobId,
} from "../../../shared/model";
import { SearchInput, when } from "../../../shared/ui";
import { ClipboardFooter } from "./ClipboardFooter";
import { ClipboardHeader } from "./ClipboardHeader";
import { ClipboardList, type ClipboardListView } from "./ClipboardList";
import * as styles from "./ClipboardPanel.css";
import { ImageLightbox } from "./ImageLightbox";
import { PreviewPanel } from "./PreviewPanel";

export type ClipboardMsg =
  | { readonly kind: "ChangeCopySep"; readonly copySepId: CopySepId }
  | { readonly kind: "CancelJob"; readonly jobId: JobId }
  | { readonly kind: "DeleteItem"; readonly id: ClipId }
  | { readonly kind: "ClearAll" }
  | { readonly kind: "StartOcr" }
  | { readonly kind: "Close" }
  | { readonly kind: "ChangeSearch"; readonly query: string }
  | { readonly kind: "ClearSearch" }
  | { readonly kind: "ToggleSelect"; readonly id: ClipId }
  | { readonly kind: "ClearSelection" }
  | { readonly kind: "FocusItem"; readonly id: ClipId }
  | { readonly kind: "TogglePreview"; readonly id: ClipId }
  | { readonly kind: "ClosePreview" }
  | { readonly kind: "CopyOne"; readonly item: ClipItem }
  | { readonly kind: "BatchCopy" }
  | { readonly kind: "Zoom"; readonly src: string }
  | { readonly kind: "CloseZoom" };

export interface ClipboardPanelProps {
  readonly items: readonly ClipItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly copySepId: CopySepId;
  readonly now: number;
  readonly visible: boolean;
  readonly searchQuery: string;
  readonly focusedId: Maybe<ClipId>;
  readonly selectedIds: readonly ClipId[];
  readonly previewId: Maybe<ClipId>;
  readonly removingIds: readonly ClipId[];
  readonly copiedId: Maybe<ClipId>;
  readonly batchCopiedChars: Maybe<number>;
  readonly zoomedThumbnail: Maybe<string>;
}

interface Wired extends ClipboardPanelProps {
  readonly dispatch: Dispatch<ClipboardMsg>;
}

function deriveListView(
  totalCount: number,
  visibleItems: readonly ClipItem[],
  runningJobs: readonly RunningJob[],
  hasSearchTokens: boolean,
): ClipboardListView {
  if (totalCount === 0 && runningJobs.length === 0) {
    return { kind: "empty" };
  }
  if (hasSearchTokens && visibleItems.length === 0) {
    return { kind: "no-match" };
  }
  return { kind: "items", visibleItems, runningJobs };
}

function deriveClipboardView(
  items: readonly ClipItem[],
  runningJobs: readonly RunningJob[],
  searchQuery: string,
  selectedIds: readonly ClipId[],
  previewId: Maybe<ClipId>,
) {
  const orderedItems = getVisibleClips(items, "");
  const hasSearchTokens = tokenizeSearchQuery(searchQuery).length > 0;
  const visibleItems = hasSearchTokens ? filterClips(orderedItems, searchQuery) : orderedItems;
  const validIds = new Set(orderedItems.map((it) => it.id));
  const activeSelectedIds = selectedIds.filter((id) => validIds.has(id));
  const orderMap = new Map<ClipId, number>(activeSelectedIds.map((id, idx) => [id, idx + 1]));
  const previewItem: Maybe<ClipItem> = maybe(
    nothing(),
    (id) => fromUndefined(orderedItems.find((it) => it.id === id)),
    previewId,
  );
  const listView = deriveListView(orderedItems.length, visibleItems, runningJobs, hasSearchTokens);
  const showSearchBar = orderedItems.length > 0 || searchQuery.length > 0;
  const matchCountLabel = hasSearchTokens ? `${visibleItems.length}件` : "";
  return {
    orderedItems,
    activeSelectedIds,
    orderMap,
    previewItem,
    listView,
    showSearchBar,
    matchCountLabel,
  };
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
  now,
  visible,
  searchQuery,
  focusedId,
  selectedIds,
  previewId,
  removingIds,
  copiedId,
  batchCopiedChars,
  zoomedThumbnail,
  dispatch,
}: Wired) {
  const {
    orderedItems,
    activeSelectedIds,
    orderMap,
    previewItem,
    listView,
    showSearchBar,
    matchCountLabel,
  } = deriveClipboardView(items, runningJobs, searchQuery, selectedIds, previewId);
  const removingSet = new Set(removingIds);
  const previewItemId = maybe<ClipItem, Maybe<ClipId>>(
    nothing(),
    (item) => just(item.id),
    previewItem,
  );

  return (
    <div className={styles.anchor}>
      {maybe(
        undefined,
        (item) => (
          <PreviewPanel
            item={item}
            searchQuery={searchQuery}
            isCopied={Maybe.contains(copiedId, item.id)}
            onCopy={(it) => dispatch({ kind: "CopyOne", item: it })}
            onZoom={(src) => dispatch({ kind: "Zoom", src })}
            onClose={() => dispatch({ kind: "ClosePreview" })}
          />
        ),
        previewItem,
      )}

      <div data-panel="clipboard" className={getPanelClass(visible, previewItem.kind === "just")}>
        <ClipboardHeader
          totalCount={orderedItems.length}
          showClearAll={orderedItems.length > 0 && searchQuery.length === 0}
          onClearAll={() => dispatch({ kind: "ClearAll" })}
          onStartOcr={() => dispatch({ kind: "StartOcr" })}
          onClose={() => dispatch({ kind: "Close" })}
        />

        {when(showSearchBar, () => (
          <div className={styles.searchRow}>
            <SearchInput
              aria-label="読み取った文字を検索"
              placeholder="読み取った文字を検索…"
              shortcutHint="/"
              value={searchQuery}
              matchCountLabel={matchCountLabel}
              onChange={(q) => dispatch({ kind: "ChangeSearch", query: q })}
              onClear={() => dispatch({ kind: "ClearSearch" })}
            />
          </div>
        ))}

        <div className={styles.list}>
          <ClipboardList
            view={listView}
            now={now}
            orderMap={orderMap}
            focusedId={focusedId}
            previewItemId={previewItemId}
            removingSet={removingSet}
            copiedId={copiedId}
            onToggleSelect={(id) => dispatch({ kind: "ToggleSelect", id })}
            onFocusItem={(id) => dispatch({ kind: "FocusItem", id })}
            onTogglePreview={(id) => dispatch({ kind: "TogglePreview", id })}
            onCopyOne={(it) => dispatch({ kind: "CopyOne", item: it })}
            onDeleteItem={(id) => dispatch({ kind: "DeleteItem", id })}
            onCancelJob={(jobId) => dispatch({ kind: "CancelJob", jobId })}
            onZoom={(src) => dispatch({ kind: "Zoom", src })}
          />
        </div>

        <ClipboardFooter
          copySepId={copySepId}
          selectedCount={activeSelectedIds.length}
          batchCopiedChars={batchCopiedChars}
          onChangeCopySep={(id) => dispatch({ kind: "ChangeCopySep", copySepId: id })}
          onClearSelection={() => dispatch({ kind: "ClearSelection" })}
          onBatchCopy={() => dispatch({ kind: "BatchCopy" })}
        />
      </div>

      {maybe(
        undefined,
        (src) => (
          <ImageLightbox src={src} onClose={() => dispatch({ kind: "CloseZoom" })} />
        ),
        zoomedThumbnail,
      )}
    </div>
  );
}
