import type { ReactNode } from "react";
import { Check, Copy, Pencil, Undo2, X } from "lucide-react";
import {
  findMatchSpans,
  isDraftOutdated,
  sliceHighlightSegments,
  type ClipItem,
  type ClipTextDraft,
  type HighlightSegment,
} from "../../../entities/clip";
import { just, maybe, nothing, type Maybe, type Dispatch } from "../../../shared/model";
import { Button, Icon, TextArea, Thumbnail, when } from "../../../shared/ui";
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

/** The text box, with the clip's text above it once another tab has changed it. */
function EditBody({ item, draft, dispatch }: Shown & { readonly draft: ClipTextDraft }) {
  return (
    <>
      {when(isDraftOutdated(draft, item), () => (
        <section className={styles.latest} aria-label="ほかのタブで保存された最新のテキスト">
          <span className={styles.boxLabel}>最新（ほかのタブで保存）</span>
          <div className={styles.latestText}>{item.text}</div>
        </section>
      ))}
      {when(isDraftOutdated(draft, item), () => (
        <span className={styles.boxLabel}>編集中</span>
      ))}
      <TextArea
        aria-label="テキストを編集"
        className={styles.editText}
        value={draft.text}
        onChange={(text) => dispatch({ kind: "ChangeEditDraft", text })}
      />
    </>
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
          () => undefined,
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
          <HighlightedText text={item.text} searchQuery={searchQuery} />,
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
