import type { ReactNode } from "react";
import { Check, Copy, Eye, Trash2 } from "lucide-react";
import { formatSnippetParts, type ClipItem, type SnippetParts } from "../../../entities/clip";
import { formatRelativeTime } from "../../../shared/lib/time";
import { matchKind, maybe, type Dispatch } from "../../../shared/model";
import { Button, Icon, Thumbnail, ToggleButton } from "../../../shared/ui";
import * as styles from "./ClipPanel.css";
import type { ClipPanelMsg } from "../model/msg";

interface ClipCardProps {
  readonly item: ClipItem;
  readonly now: number;
  readonly order: number;
  readonly isAtCursor: boolean;
  readonly isPreviewing: boolean;
  readonly isRemoving: boolean;
  readonly isCopied: boolean;
  readonly dispatch: Dispatch<ClipPanelMsg>;
}

function ClipCardActions({
  item,
  visible,
  isPreviewing,
  isCopied,
  dispatch,
}: {
  readonly item: ClipItem;
  readonly visible: boolean;
  readonly isPreviewing: boolean;
  readonly isCopied: boolean;
  readonly dispatch: Dispatch<ClipPanelMsg>;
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
          dispatch({ kind: "TogglePreview", id: item.id });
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
          dispatch({ kind: "CopyClip", item: item });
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
          dispatch({ kind: "DeleteClip", id: item.id });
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
  isAtCursor,
  isPreviewing,
  isRemoving,
  isCopied,
  dispatch,
}: ClipCardProps) {
  const isSelected = order > 0;
  const snippet = formatSnippetParts(item.text);

  const cardClass = [
    styles.item,
    isSelected ? styles.itemSelected : "",
    isAtCursor ? styles.itemAtCursor : "",
    isRemoving ? styles.itemRemoving : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cardClass} data-cursor={isAtCursor ? "true" : undefined}>
      <div
        role="button"
        tabIndex={0}
        aria-label="クリップにフォーカス"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => dispatch({ kind: "SetClipCursor", id: item.id })}
        onDoubleClick={() => dispatch({ kind: "TogglePreview", id: item.id })}
        onKeyDown={(e) => {
          if (e.key === " ") {
            e.preventDefault();
            dispatch({ kind: "ToggleSelect", id: item.id });
          } else if (e.key === "Enter") {
            e.preventDefault();
            dispatch({ kind: "CopyClip", item: item });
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
            dispatch({ kind: "ToggleSelect", id: item.id });
          }}
          className={
            isSelected ? `${styles.orderBadge} ${styles.orderBadgeSelected}` : styles.orderBadge
          }
        >
          {isSelected ? order : ""}
        </ToggleButton>

        {maybe(item.thumb, undefined, (src) => (
          <Thumbnail
            src={src}
            stopPropagation
            onZoom={(zoomed) => dispatch({ kind: "Zoom", src: zoomed })}
            className={styles.thumb}
          />
        ))}

        <div className={styles.itemBody}>
          <div
            className={
              isAtCursor || isSelected ? `${styles.snip} ${styles.snipSelected}` : styles.snip
            }
          >
            {renderSnippet(snippet)}
          </div>
          <div className={styles.itemMeta}>
            {item.text.length}文字 · {formatRelativeTime(item.createdAt, now)}
            {maybe(item.extractedText, "", () => " · 編集済み")}
          </div>
        </div>

        <ClipCardActions
          dispatch={dispatch}
          item={item}
          visible={isAtCursor || isSelected || isPreviewing || isCopied}
          isPreviewing={isPreviewing}
          isCopied={isCopied}
        />
      </div>
    </div>
  );
}
