import type { ReactNode } from "react";
import { Check, Copy, X } from "lucide-react";
import {
  findMatchSpans,
  sliceHighlightSegments,
  type ClipItem,
  type HighlightSegment,
} from "../../../entities/clip";
import { just, maybe, nothing, type Maybe, type Dispatch } from "../../../shared/model";
import { Button, Icon, Thumbnail } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";
import type { ClipboardMsg } from "../model/msg";

interface PreviewPanelProps {
  readonly item: ClipItem;
  readonly searchQuery?: string;
  readonly isCopied: boolean;
  readonly dispatch: Dispatch<ClipboardMsg>;
}

export function PreviewPanel({ item, searchQuery = "", isCopied, dispatch }: PreviewPanelProps) {
  const matchSpans = searchQuery.length > 0 ? findMatchSpans(item.text, searchQuery) : [];
  const segments: Maybe<readonly HighlightSegment[]> =
    matchSpans.length > 0 ? just(sliceHighlightSegments(item.text, matchSpans)) : nothing();

  return (
    <div className={styles.previewPanel}>
      <div className={styles.head}>
        <div className={styles.headLeft}>
          <span className={styles.headTitle}>プレビュー</span>
          <span className={styles.count}>{item.text.length}文字</span>
        </div>
        <div className={styles.headRight}>
          <Button
            title="このテキストをコピー"
            aria-label="コピー"
            onClick={() => dispatch({ kind: "CopyClip", item: item })}
            className={styles.iconBtn}
          >
            {isCopied ? (
              <Icon icon={Check} size={16} stroke="bold" />
            ) : (
              <Icon icon={Copy} size={15} />
            )}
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
      </div>

      <div className={styles.previewBody}>
        {maybe(
          undefined,
          (src) => (
            <Thumbnail
              src={src}
              onZoom={(zoomed) => dispatch({ kind: "Zoom", src: zoomed })}
              className={styles.previewImg}
            />
          ),
          item.thumb,
        )}
        <div className={styles.fullText}>
          {maybe<readonly HighlightSegment[], ReactNode>(
            item.text,
            (segs) =>
              segs.map((seg, index) =>
                seg.matched ? (
                  <mark key={index} className={styles.highlight}>
                    {seg.text}
                  </mark>
                ) : (
                  <span key={index}>{seg.text}</span>
                ),
              ),
            segments,
          )}
        </div>
      </div>
    </div>
  );
}
