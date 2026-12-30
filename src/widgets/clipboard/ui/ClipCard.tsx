import type { ReactNode } from "react";
import { Check, Copy, Eye, Trash2 } from "lucide-react";
import { formatSnippetParts, type ClipItem, type SnippetParts } from "../../../entities/clip";
import { formatRelativeTime } from "../../../shared/lib/time";
import { fromNonEmpty, matchKind, maybe, type ClipId } from "../../../shared/model";
import { Button, Icon, Thumbnail, ToggleButton } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface ClipCardProps {
  readonly item: ClipItem;
  readonly now: number;
  readonly order: number;
  readonly isFocused: boolean;
  readonly isPreviewing: boolean;
  readonly isRemoving: boolean;
  readonly isCopied: boolean;
  readonly onToggleSelect: (id: ClipId) => void;
  readonly onFocus: (id: ClipId) => void;
  readonly onTogglePreview: (id: ClipId) => void;
  readonly onCopy: (item: ClipItem) => void;
  readonly onDelete: (id: ClipId) => void;
  readonly onZoom: (src: string) => void;
}

function ClipCardActions({
  item,
  visible,
  isPreviewing,
  isCopied,
  onTogglePreview,
  onCopy,
  onDelete,
}: {
  readonly item: ClipItem;
  readonly visible: boolean;
  readonly isPreviewing: boolean;
  readonly isCopied: boolean;
  readonly onTogglePreview: (id: ClipId) => void;
  readonly onCopy: (item: ClipItem) => void;
  readonly onDelete: (id: ClipId) => void;
}) {
  return (
    <div
      className={
        visible ? `${styles.itemActions} ${styles.itemActionsVisible}` : styles.itemActions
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
        {isCopied ? <Icon icon={Check} size={16} stroke="bold" /> : <Icon icon={Copy} size={15} />}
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
  );
}

function renderSnippet(snippet: SnippetParts): ReactNode {
  return matchKind<SnippetParts, ReactNode>(snippet, {
    full: ({ text }) => <span className={styles.snipHead}>{text}</span>,
    truncated: ({ head, tail }) => (
      <>
        <span className={styles.snipHead}>{head}</span>
        <span className={styles.snipDots}>…</span>
        <span className={styles.snipTail}>{tail}</span>
      </>
    ),
  });
}

export function ClipCard({
  item,
  now,
  order,
  isFocused,
  isPreviewing,
  isRemoving,
  isCopied,
  onToggleSelect,
  onFocus,
  onTogglePreview,
  onCopy,
  onDelete,
  onZoom,
}: ClipCardProps) {
  const isSelected = order > 0;
  const snippet = formatSnippetParts(item.text);
  const thumb = fromNonEmpty(item.thumb);

  const cardClass = [
    styles.item,
    isSelected ? styles.itemSelected : "",
    isFocused ? styles.itemFocused : "",
    isRemoving ? styles.itemRemoving : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cardClass} data-focused={isFocused ? "true" : undefined}>
      <div
        role="button"
        tabIndex={0}
        aria-label="クリップにフォーカス"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onFocus(item.id)}
        onDoubleClick={() => onTogglePreview(item.id)}
        onKeyDown={(e) => {
          if (e.key === " ") {
            e.preventDefault();
            onToggleSelect(item.id);
          } else if (e.key === "Enter") {
            e.preventDefault();
            onCopy(item);
          }
        }}
        className={styles.itemRow}
      >
        <ToggleButton
          title="まとめてコピーの対象に追加 / 解除 (Space)"
          aria-label="クリップを選択"
          pressed={isSelected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item.id);
          }}
          className={
            isSelected ? `${styles.orderBadge} ${styles.orderBadgeSelected}` : styles.orderBadge
          }
        >
          {isSelected ? order : ""}
        </ToggleButton>

        {maybe(
          undefined,
          (src) => (
            <Thumbnail src={src} stopPropagation onZoom={onZoom} className={styles.thumb} />
          ),
          thumb,
        )}

        <div className={styles.itemBody}>
          <div
            className={
              isFocused || isSelected ? `${styles.snip} ${styles.snipSelected}` : styles.snip
            }
          >
            {renderSnippet(snippet)}
          </div>
          <div className={styles.itemMeta}>
            {item.text.length}文字 · {formatRelativeTime(item.createdAt, now)}
          </div>
        </div>

        <ClipCardActions
          item={item}
          visible={isFocused || isSelected || isPreviewing || isCopied}
          isPreviewing={isPreviewing}
          isCopied={isCopied}
          onTogglePreview={onTogglePreview}
          onCopy={onCopy}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
