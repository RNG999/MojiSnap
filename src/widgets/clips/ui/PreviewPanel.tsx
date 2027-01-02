import type { ReactNode } from "react";
import { Check, Copy, Pencil, Undo2, X } from "lucide-react";
import {
  DRAFT_SIDES,
  findMatchSpans,
  isDraftOutdated,
  sliceHighlightSegments,
  type ClipItem,
  type ClipTextDraft,
  type HighlightSegment,
} from "../../../entities/clip";
import { just, maybe, nothing, type Maybe, type Dispatch } from "../../../shared/model";
import { Button, Icon, TextArea, Thumbnail, ToggleGroup, when } from "../../../shared/ui";
import * as styles from "./ClipPanel.css";
import type { ClipPanelMsg } from "../model/msg";

interface PreviewPanelProps {
  readonly item: ClipItem;
  readonly searchQuery?: string;
  readonly editDraft: Maybe<ClipTextDraft>;
  readonly isCopied: boolean;
  readonly dispatch: Dispatch<ClipPanelMsg>;
}

interface Shown {
  readonly item: ClipItem;
  readonly dispatch: Dispatch<ClipPanelMsg>;
}

function ViewButtons({ item, isCopied, dispatch }: Shown & { readonly isCopied: boolean }) {
  return (
    <div className={styles.headRight}>
      {maybe(item.extractedText, undefined, () => (
        <Button
          title="抽出時のテキストに戻す"
          aria-label="抽出時に戻す"
          onClick={() => dispatch({ kind: "RevertToExtracted", id: item.id })}
          className={styles.iconBtn}
        >
          <Icon icon={Undo2} size={15} />
        </Button>
      ))}
      <Button
        title="テキストを編集"
        aria-label="編集"
        onClick={() => dispatch({ kind: "StartEdit" })}
        className={styles.iconBtn}
      >
        <Icon icon={Pencil} size={15} />
      </Button>
      <Button
        title="このテキストをコピー"
        aria-label="コピー"
        onClick={() => dispatch({ kind: "CopyClip", item: item })}
        className={styles.iconBtn}
      >
        {isCopied ? <Icon icon={Check} size={16} stroke="bold" /> : <Icon icon={Copy} size={15} />}
      </Button>
      <Button
        title="プレビューを閉じる (Esc)"
        aria-label="プレビューを閉じる"
        onClick={() => dispatch({ kind: "ClosePreview" })}
        className={styles.iconBtn}
      >
        <Icon icon={X} size={16} />
      </Button>
    </div>
  );
}

/** Always there, so that it can slide open and shut; its buttons work only while a draft is. */
function EditFooter({
  draft,
  dispatch,
}: Pick<Shown, "dispatch"> & { readonly draft: Maybe<ClipTextDraft> }) {
  const isOpen = maybe(draft, false, () => true);
  return (
    <div
      className={isOpen ? `${styles.footDrawer} ${styles.footDrawerOpen}` : styles.footDrawer}
      aria-hidden={!isOpen}
    >
      <div className={styles.footDrawerInner}>
        <div className={styles.editFoot}>
          <Button
            title="編集を取り消す (Esc)"
            aria-label="取り消し"
            disabled={!isOpen}
            onClick={() => dispatch({ kind: "CancelEdit" })}
            className={styles.clearSelBtn}
          >
            取り消し
          </Button>
          <Button
            title="保存 (Ctrl+Enter)"
            aria-label="保存"
            disabled={maybe(draft, true, ({ text }) => text.length === 0)}
            onClick={() => dispatch({ kind: "SaveEdit" })}
            className={styles.saveBtn}
          >
            保存
          </Button>
        </div>
      </div>
    </div>
  );
}

function HighlightedText({
  text,
  searchQuery,
}: {
  readonly text: string;
  readonly searchQuery: string;
}) {
  const matchSpans = searchQuery.length > 0 ? findMatchSpans(text, searchQuery) : [];
  const segments: Maybe<readonly HighlightSegment[]> =
    matchSpans.length > 0 ? just(sliceHighlightSegments(text, matchSpans)) : nothing();
  return (
    <div className={styles.fullText}>
      {maybe<readonly HighlightSegment[], ReactNode>(segments, text, (segs) =>
        segs.map((seg, index) =>
          seg.matched ? (
            <mark key={index} className={styles.highlight}>
              {seg.text}
            </mark>
          ) : (
            <span key={index}>{seg.text}</span>
          ),
        ),
      )}
    </div>
  );
}

interface FrameProps extends Shown {
  readonly title: string;
  readonly shownText: string;
  readonly headRight: ReactNode;
  readonly children: ReactNode;
}

/** What viewing and editing share: the head, the cut-out image, and the place of the text. */
function Frame({ item, dispatch, title, shownText, headRight, children }: FrameProps) {
  return (
    <>
      <div className={styles.head}>
        <div className={styles.headLeft}>
          <span className={styles.headTitle}>{title}</span>
          <span className={styles.count}>{shownText.length}文字</span>
        </div>
        {headRight}
      </div>
      <div className={styles.previewBody}>
        {maybe(item.thumb, undefined, (src) => (
          <Thumbnail
            src={src}
            onZoom={(zoomed) => dispatch({ kind: "Zoom", src: zoomed })}
            className={styles.previewImg}
          />
        ))}
        {children}
      </div>
    </>
  );
}

function Viewing({
  item,
  searchQuery,
  isCopied,
  dispatch,
}: Shown & { readonly searchQuery: string; readonly isCopied: boolean }) {
  return (
    <Frame
      item={item}
      dispatch={dispatch}
      title="プレビュー"
      shownText={item.text}
      headRight={<ViewButtons item={item} isCopied={isCopied} dispatch={dispatch} />}
    >
      <HighlightedText key={item.text} text={item.text} searchQuery={searchQuery} />
    </Frame>
  );
}

/** Once another tab has changed the clip, its latest text can be looked at in the draft's place. */
function Editing({ item, draft, dispatch }: Shown & { readonly draft: ClipTextDraft }) {
  const isOutdated = isDraftOutdated(draft, item);
  const showsLatest = isOutdated && draft.side === "latest";
  const sideSwitch = when(isOutdated, () => (
    <div className={styles.headRight}>
      <ToggleGroup
        options={DRAFT_SIDES}
        value={draft.side}
        ariaLabelPrefix="表示"
        size="sm"
        onChange={(side) => dispatch({ kind: "ShowDraftSide", side })}
      />
    </div>
  ));
  return (
    <Frame
      item={item}
      dispatch={dispatch}
      title="編集"
      shownText={showsLatest ? item.text : draft.text}
      headRight={sideSwitch}
    >
      {when(showsLatest, () => (
        <div className={styles.fullText}>{item.text}</div>
      ))}
      <TextArea
        aria-label="テキストを編集"
        className={showsLatest ? styles.editTextHidden : styles.editText}
        value={draft.text}
        onChange={(text) => dispatch({ kind: "ChangeEditDraft", text })}
      />
    </Frame>
  );
}

export function PreviewPanel({
  item,
  searchQuery = "",
  editDraft,
  isCopied,
  dispatch,
}: PreviewPanelProps) {
  return (
    <div className={styles.previewPanel}>
      {maybe<ClipTextDraft, ReactNode>(
        editDraft,
        <Viewing item={item} searchQuery={searchQuery} isCopied={isCopied} dispatch={dispatch} />,
        (draft) => (
          <Editing item={item} draft={draft} dispatch={dispatch} />
        ),
      )}
      <EditFooter draft={editDraft} dispatch={dispatch} />
    </div>
  );
}
