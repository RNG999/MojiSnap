import { Check, Copy, Eye, Trash2 } from "lucide-react";
import {
  buildSearchSnippet,
  findMatchSpans,
  formatSnippetParts,
  type ClipItem,
} from "../../../entities/clip";
import { formatRelativeTime } from "../../../shared/lib/time";
import type { ClipId } from "../../../shared/model";
import { Button, Icon, Thumbnail } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface ClipCardProps {
  readonly item: ClipItem;
  readonly now: number;
  readonly order: number;
  readonly searchQuery?: string;
  readonly isPreviewing: boolean;
  readonly isRemoving: boolean;
  readonly isCopied: boolean;
  readonly onToggleSelect: (id: ClipId) => void;
  readonly onTogglePreview: (id: ClipId) => void;
  readonly onCopy: (item: ClipItem) => void;
  readonly onDelete: (id: ClipId) => void;
  readonly onZoom: (src: string) => void;
}

function ClipSnippet({
  text,
  searchQuery,
  isSelected,
}: {
  readonly text: string;
  readonly searchQuery: string;
  readonly isSelected: boolean;
}) {
  const snipClass = isSelected ? `${styles.snip} ${styles.snipSelected}` : styles.snip;
  const matchSpans = searchQuery.length > 0 ? findMatchSpans(text, searchQuery) : [];
  if (matchSpans.length > 0) {
    const kwic = buildSearchSnippet(text, matchSpans);
    return (
      <div className={snipClass}>
        {kwic.prefixEllipsis && <span className={styles.snipDots}>…</span>}
        <span className={styles.snipHead}>
          {kwic.segments.map((seg, idx) =>
            seg.matched ? (
              <mark key={idx} className={styles.highlight}>
                {seg.text}
              </mark>
            ) : (
              <span key={idx}>{seg.text}</span>
            ),
          )}
        </span>
        {kwic.suffixEllipsis && <span className={styles.snipDots}>…</span>}
      </div>
    );
  }

  const { head, tail, truncated } = formatSnippetParts(text);
  return (
    <div className={snipClass}>
      <span className={styles.snipHead}>{head}</span>
      {truncated && (
        <>
          <span className={styles.snipDots}>…</span>
          <span className={styles.snipTail}>{tail}</span>
        </>
      )}
    </div>
  );
}

export function ClipCard({
  item,
  now,
  order,
  searchQuery = "",
  isPreviewing,
  isRemoving,
  isCopied,
  onToggleSelect,
  onTogglePreview,
  onCopy,
  onDelete,
  onZoom,
}: ClipCardProps) {
  const isSelected = order > 0;

  const cardClass = [
    styles.item,
    isSelected ? styles.itemSelected : "",
    isRemoving ? styles.itemRemoving : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cardClass}>
      <div
        role="button"
        tabIndex={0}
        aria-label="クリップを選択"
        onClick={() => onToggleSelect(item.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggleSelect(item.id);
          }
        }}
        className={styles.itemRow}
      >
        <span
          className={
            isSelected ? `${styles.orderBadge} ${styles.orderBadgeSelected}` : styles.orderBadge
          }
        >
          {isSelected ? order : ""}
        </span>

        {item.thumb && (
          <Thumbnail src={item.thumb} stopPropagation onZoom={onZoom} className={styles.thumb} />
        )}

        <div className={styles.itemBody}>
          <ClipSnippet text={item.text} searchQuery={searchQuery} isSelected={isSelected} />
          <div className={styles.itemMeta}>
            {item.text.length}文字 · {formatRelativeTime(item.createdAt, now)}
          </div>
        </div>

        <div
          className={
            isSelected || isPreviewing || isCopied
              ? `${styles.itemActions} ${styles.itemActionsVisible}`
              : styles.itemActions
          }
        >
          <Button
            title="プレビュー・全文を表示"
            aria-label="プレビュー"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePreview(item.id);
            }}
            className={isPreviewing ? styles.iconBtnActive : styles.iconBtn}
          >
            <Icon icon={Eye} size={15} />
          </Button>

          <Button
            title="このテキストをコピー"
            aria-label="コピー"
            onClick={(e) => {
              e.stopPropagation();
              onCopy(item);
            }}
            className={styles.iconBtn}
          >
            {isCopied ? (
              <Icon icon={Check} size={16} stroke="bold" />
            ) : (
              <Icon icon={Copy} size={15} />
            )}
          </Button>

          <Button
            title="削除"
            aria-label="削除"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id);
            }}
            className={styles.delBtn}
          >
            <Icon icon={Trash2} size={15} />
          </Button>
        </div>
      </div>
    </div>
  );
}
