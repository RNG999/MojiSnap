import type { ReactNode } from "react";
import { Check, Copy, Pencil, Undo2, X } from "lucide-react";
import {
  DRAFT_SIDES,
  findChangedSpan,
  findMatchSpans,
  isDraftOutdated,
  sliceHighlightSegments,
  type ClipItem,
  type ClipTextDraft,
  type HighlightSegment,
  type TextSpan,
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

interface EditFooterProps {
  readonly draft: ClipTextDraft;
  readonly dispatch: Dispatch<ClipPanelMsg>;
}

function EditFooter({ draft, dispatch }: EditFooterProps) {
  return (
    <div className={styles.editFoot}>
      <Button
        title="編集を取り消す (Esc)"
        aria-label="取り消し"
        onClick={() => dispatch({ kind: "CancelEdit" })}
        className={styles.clearSelBtn}
      >
        取り消し
      </Button>
      <Button
        title="保存 (Ctrl+Enter)"
        aria-label="保存"
        disabled={draft.text.length === 0}
        onClick={() => dispatch({ kind: "SaveEdit" })}
        className={styles.saveBtn}
      >
        保存
      </Button>
    </div>
  );
}

/** The text box; once another tab has changed the clip, its latest text can be looked at in its place. */
function EditBody({ item, draft, dispatch }: Shown & { readonly draft: ClipTextDraft }) {
  const showsLatest = isDraftOutdated(draft, item) && draft.side === "latest";
  return (
    <>
      {when(showsLatest, () => (
        <HighlightedText text={item.text} spans={findChangedSpan(draft.startedFrom, item.text)} />
      ))}
      <TextArea
        aria-label="テキストを編集"
        className={showsLatest ? styles.editTextHidden : styles.editText}
        value={draft.text}
        onChange={(text) => dispatch({ kind: "ChangeEditDraft", text })}
      />
    </>
  );
}

function DraftSides({
  draft,
  dispatch,
}: Pick<Shown, "dispatch"> & { readonly draft: ClipTextDraft }) {
  return (
    <div className={styles.headRight}>
      <ToggleGroup
        options={DRAFT_SIDES}
        value={draft.side}
        ariaLabelPrefix="表示"
        size="sm"
        onChange={(side) => dispatch({ kind: "ShowDraftSide", side })}
      />
    </div>
  );
}

function HighlightedText({
  text,
  spans,
}: {
  readonly text: string;
  readonly spans: readonly TextSpan[];
}) {
  const segments: Maybe<readonly HighlightSegment[]> =
    spans.length > 0 ? just(sliceHighlightSegments(text, spans)) : nothing();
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

export function PreviewPanel({
  item,
  searchQuery = "",
  editDraft,
  isCopied,
  dispatch,
}: PreviewPanelProps) {
  const isEditing = maybe(editDraft, false, () => true);
  const wasEdited = maybe(item.extractedText, false, () => true);
  return (
    <div className={styles.previewPanel}>
      <div className={styles.head}>
        <div className={styles.headLeft}>
          <span className={styles.headTitle}>{isEditing ? "編集" : "プレビュー"}</span>
          <span className={styles.count}>
            {maybe(editDraft, item.text, (draft) => draft.text).length}文字
          </span>
          {when(!isEditing && wasEdited, () => (
            <span className={styles.editedMark}>編集済み</span>
          ))}
        </div>
        {maybe<ClipTextDraft, ReactNode>(
          editDraft,
          <ViewButtons item={item} isCopied={isCopied} dispatch={dispatch} />,
          (draft) =>
            when(isDraftOutdated(draft, item), () => (
              <DraftSides draft={draft} dispatch={dispatch} />
            )),
        )}
      </div>

      <div className={styles.previewBody}>
        {maybe(item.thumb, undefined, (src) => (
          <Thumbnail
            src={src}
            onZoom={(zoomed) => dispatch({ kind: "Zoom", src: zoomed })}
            className={styles.previewImg}
          />
        ))}
        {maybe<ClipTextDraft, ReactNode>(
          editDraft,
          <HighlightedText text={item.text} spans={findMatchSpans(item.text, searchQuery)} />,
          (draft) => (
            <EditBody item={item} draft={draft} dispatch={dispatch} />
          ),
        )}
      </div>
      {maybe<ClipTextDraft, ReactNode>(editDraft, undefined, (draft) => (
        <EditFooter draft={draft} dispatch={dispatch} />
      ))}
    </div>
  );
}
