import { ClipboardList, ScanText, X } from "lucide-react";
import { CLIP_MAX_ITEMS } from "../../../shared/config";
import { Button, Icon } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface ClipboardHeaderProps {
  readonly totalCount: number;
  readonly visibleCount: number;
  readonly hasSearchTokens: boolean;
  readonly showClearAll: boolean;
  readonly onClearAll: () => void;
  readonly onStartOcr: () => void;
  readonly onClose: () => void;
}

export function ClipboardHeader({
  totalCount,
  visibleCount,
  hasSearchTokens,
  showClearAll,
  onClearAll,
  onStartOcr,
  onClose,
}: ClipboardHeaderProps) {
  const countLabel = hasSearchTokens
    ? `${visibleCount} / ${totalCount}`
    : `${totalCount} / ${CLIP_MAX_ITEMS}`;
  const countTitle = hasSearchTokens
    ? `${totalCount}件中${visibleCount}件が一致`
    : `最新${CLIP_MAX_ITEMS}件まで保存（古いものから自動で削除されます）`;

  return (
    <div className={styles.head}>
      <div className={styles.headLeft}>
        <span className={styles.headIcon}>
          <Icon icon={ClipboardList} size={16} />
        </span>
        <span className={styles.headTitle}>クリップボード</span>
        <span className={styles.count} title={countTitle}>
          {countLabel}
        </span>
      </div>

      <div className={styles.headRight}>
        {showClearAll && (
          <Button aria-label="すべて削除" onClick={onClearAll} className={styles.textBtn}>
            すべて削除
          </Button>
        )}
        <Button
          title="範囲を選択して文字を認識 (S / Alt+Shift+C)"
          aria-label="範囲を選択して文字を認識"
          onClick={onStartOcr}
          className={styles.iconBtn}
        >
          <Icon icon={ScanText} size={16} />
        </Button>
        <Button
          title="閉じる (Esc)"
          aria-label="閉じる"
          onClick={onClose}
          className={styles.iconBtn}
        >
          <Icon icon={X} size={16} />
        </Button>
      </div>
    </div>
  );
}
