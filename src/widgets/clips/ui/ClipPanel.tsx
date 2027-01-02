import {
  filterClips,
  getVisibleClips,
  tokenizeSearchQuery,
  type ClipItem,
  type ClipTextDraft,
  type CopySepId,
} from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import {
  toMaybe,
  just,
  Maybe,
  maybe,
  nothing,
  type ClipId,
  type Dispatch,
} from "../../../shared/model";
import { SearchInput, when } from "../../../shared/ui";
import { ClipPanelFooter } from "./ClipPanelFooter";
import { ClipPanelHeader } from "./ClipPanelHeader";
import { ClipList, type ClipListView } from "./ClipList";
import * as styles from "./ClipPanel.css";
import { ImageLightbox } from "./ImageLightbox";
import type { ClipPanelMsg } from "../model/msg";
import { PreviewPanel } from "./PreviewPanel";

export interface ClipPanelProps {
  readonly items: readonly ClipItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly copySepId: CopySepId;
  readonly now: number;
  readonly visible: boolean;
  readonly searchQuery: string;
  readonly cursorId: Maybe<ClipId>;
  readonly selectedIds: readonly ClipId[];
  readonly previewId: Maybe<ClipId>;
  readonly editDraft: Maybe<ClipTextDraft>;
  readonly removingIds: readonly ClipId[];
  readonly copiedId: Maybe<ClipId>;
  readonly batchCopiedChars: Maybe<number>;
  readonly zoomedThumbnail: Maybe<string>;
}

interface Wired {
  readonly shown: ClipPanelProps;
  readonly dispatch: Dispatch<ClipPanelMsg>;
}

function deriveListView(
  totalCount: number,
  visibleItems: readonly ClipItem[],
  runningJobs: readonly RunningJob[],
  hasSearchTokens: boolean,
): ClipListView {
  if (totalCount === 0 && runningJobs.length === 0) {
    return { kind: "empty" };
  }
  if (hasSearchTokens && visibleItems.length === 0) {
    return { kind: "no-match" };
  }
  return { kind: "items", visibleItems, runningJobs };
}

function deriveClipPanelView(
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
  const previewItem: Maybe<ClipItem> = maybe(previewId, nothing(), (id) =>
    toMaybe(orderedItems.find((it) => it.id === id)),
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

export function ClipPanel({ shown, dispatch }: Wired) {
  const {
    items,
    runningJobs,
    copySepId,
    now,
    visible,
    searchQuery,
    cursorId,
    selectedIds,
    previewId,
    editDraft,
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
  } = deriveClipPanelView(items, runningJobs, searchQuery, selectedIds, previewId);
  const removingSet = new Set(removingIds);
  const previewItemId = maybe(previewItem, nothing(), (item) => just(item.id));

  return (
    <div className={styles.anchor}>
      {maybe(previewItem, undefined, (item) => (
        <PreviewPanel
          dispatch={dispatch}
          item={item}
          searchQuery={searchQuery}
          editDraft={editDraft}
          isCopied={Maybe.elem(copiedId, item.id)}
        />
      ))}

      <div data-panel="clips" className={getPanelClass(visible, previewItem.kind === "just")}>
        <ClipPanelHeader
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
          <ClipList
            dispatch={dispatch}
            view={listView}
            now={now}
            orderMap={orderMap}
            cursorId={cursorId}
            previewItemId={previewItemId}
            removingSet={removingSet}
            copiedId={copiedId}
          />
        </div>

        <ClipPanelFooter
          dispatch={dispatch}
          copySepId={copySepId}
          selectedCount={activeSelectedIds.length}
          batchCopiedChars={batchCopiedChars}
        />
      </div>

      {maybe(zoomedThumbnail, undefined, (src) => (
        <ImageLightbox dispatch={dispatch} src={src} />
      ))}
    </div>
  );
}
