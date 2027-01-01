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
} from "../../../shared/model";
import { SearchInput, when } from "../../../shared/ui";
import { ClipboardFooter } from "./ClipboardFooter";
import { ClipboardHeader } from "./ClipboardHeader";
import { ClipboardList, type ClipboardListView } from "./ClipboardList";
import * as styles from "./ClipboardPanel.css";
import { ImageLightbox } from "./ImageLightbox";
import type { ClipboardMsg } from "../model/msg";
import { PreviewPanel } from "./PreviewPanel";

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

interface Wired {
  readonly shown: ClipboardPanelProps;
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
  const orderMap = new Map<ClipId, number>(activeSelectedIds.map((id, index) => [id, index + 1]));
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

export function ClipboardPanel({ shown, dispatch }: Wired) {
  const {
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
  } = shown;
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
            dispatch={dispatch}
            item={item}
            searchQuery={searchQuery}
            isCopied={Maybe.contains(copiedId, item.id)}
          />
        ),
        previewItem,
      )}

      <div data-panel="clipboard" className={getPanelClass(visible, previewItem.kind === "just")}>
        <ClipboardHeader
          dispatch={dispatch}
          totalCount={orderedItems.length}
          showClearAll={orderedItems.length > 0 && searchQuery.length === 0}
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
            dispatch={dispatch}
            view={listView}
            now={now}
            orderMap={orderMap}
            focusedId={focusedId}
            previewItemId={previewItemId}
            removingSet={removingSet}
            copiedId={copiedId}
          />
        </div>

        <ClipboardFooter
          dispatch={dispatch}
          copySepId={copySepId}
          selectedCount={activeSelectedIds.length}
          batchCopiedChars={batchCopiedChars}
        />
      </div>

      {maybe(
        undefined,
        (src) => (
          <ImageLightbox dispatch={dispatch} src={src} />
        ),
        zoomedThumbnail,
      )}
    </div>
  );
}
