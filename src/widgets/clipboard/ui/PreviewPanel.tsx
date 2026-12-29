import { Check, Copy, X } from "lucide-react";
import { findMatchSpans, sliceHighlightSegments, type ClipItem } from "../../../entities/clip";
import { Button, Icon, Thumbnail } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface PreviewPanelProps {
  readonly item: ClipItem;
  readonly searchQuery?: string;
  readonly isCopied: boolean;
  readonly onCopy: (item: ClipItem) => void;
  readonly onZoom: (src: string) => void;
  readonly onClose: () => void;
}

export function PreviewPanel({
  item,
  searchQuery = "",
  isCopied,
  onCopy,
  onZoom,
  onClose,
}: PreviewPanelProps) {
  const matchSpans = searchQuery.length > 0 ? findMatchSpans(item.text, searchQuery) : [];
  const segments =
    matchSpans.length > 0 ? sliceHighlightSegments(item.text, matchSpans) : undefined;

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
            onClick={() => onCopy(item)}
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
            onClick={onClose}
            className={styles.iconBtn}
          >
            <Icon icon={X} size={16} />
          </Button>
        </div>
      </div>

      <div className={styles.previewBody}>
        {item.thumb && <Thumbnail src={item.thumb} onZoom={onZoom} className={styles.previewImg} />}
        <div className={styles.fullText}>
          {segments
            ? segments.map((seg, idx) =>
                seg.matched ? (
                  <mark key={idx} className={styles.highlight}>
                    {seg.text}
                  </mark>
                ) : (
                  <span key={idx}>{seg.text}</span>
                ),
              )
            : item.text}
        </div>
      </div>
    </div>
  );
}
