import { Check, Copy, X } from "lucide-react";
import type { ClipItem } from "../../../entities/clip";
import { Button, vars } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface PreviewPaneProps {
  readonly item: ClipItem;
  readonly isCopied: boolean;
  readonly onCopy: (item: ClipItem) => void;
  readonly onZoom: (src: string) => void;
  readonly onClose: () => void;
}

export function PreviewPane({ item, isCopied, onCopy, onZoom, onClose }: PreviewPaneProps) {
  return (
    <div className={styles.previewPane}>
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
              <Check size={16} strokeWidth={vars.icon.stroke.bold} />
            ) : (
              <Copy size={15} strokeWidth={vars.icon.stroke.base} />
            )}
          </Button>
          <Button
            title="プレビューを閉じる (Esc)"
            aria-label="プレビューを閉じる"
            onClick={onClose}
            className={styles.iconBtn}
          >
            <X size={16} strokeWidth={vars.icon.stroke.base} />
          </Button>
        </div>
      </div>

      <div className={styles.previewBody}>
        {item.thumb && (
          <img
            src={item.thumb}
            alt=""
            title="クリックして拡大"
            aria-label="画像を拡大"
            draggable={false}
            onClick={() => onZoom(item.thumb)}
            className={styles.previewImg}
          />
        )}
        <div className={styles.fullText}>{item.text}</div>
      </div>
    </div>
  );
}
