import type { Dispatch } from "../../../shared/model";
import { ClipboardList, ScanText, X } from "lucide-react";
import { CLIP_MAX_ITEMS } from "../../../shared/config";
import { Button, Icon, when } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";
import type { ClipboardMsg } from "../model/msg";

interface ClipboardHeaderProps {
  readonly totalCount: number;
  readonly showClearAll: boolean;
  readonly dispatch: Dispatch<ClipboardMsg>;
}

export function ClipboardHeader({ totalCount, showClearAll, dispatch }: ClipboardHeaderProps) {
  return (
    <div className={styles.head}>
      <div className={styles.headLeft}>
        <span className={styles.headIcon}>
          <Icon icon={ClipboardList} size={16} />
        </span>
        <span className={styles.headTitle}>クリップボード</span>
        <span
          className={styles.count}
          title={`最新${CLIP_MAX_ITEMS}件まで保存（古いものから自動で削除されます）`}
        >
          {totalCount} / {CLIP_MAX_ITEMS}
        </span>
      </div>

      <div className={styles.headRight}>
        {when(showClearAll, () => (
          <Button
            aria-label="すべて削除"
            onClick={() => dispatch({ kind: "ClearClips" })}
            className={styles.textBtn}
          >
            すべて削除
          </Button>
        ))}
        <Button
          title="範囲を選択して文字を認識 (S / Alt+Shift+C)"
          aria-label="範囲を選択して文字を認識"
          onClick={() => dispatch({ kind: "StartOcr" })}
          className={styles.iconBtn}
        >
          <Icon icon={ScanText} size={16} />
        </Button>
        <Button
          title="閉じる (Esc)"
          aria-label="閉じる"
          onClick={() => dispatch({ kind: "Close" })}
          className={styles.iconBtn}
        >
          <Icon icon={X} size={16} />
        </Button>
      </div>
    </div>
  );
}
