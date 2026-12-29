import { Check, Layers } from "lucide-react";
import { COPY_SEPS, type CopySepId } from "../../../entities/clip";
import { maybe, type Maybe } from "../../../shared/model";
import { Button, Icon, SegmentedControl } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface ClipboardFooterProps {
  readonly copySepId: CopySepId;
  readonly selectedCount: number;
  readonly batchCopiedChars: Maybe<number>;
  readonly onChangeCopySep: (id: CopySepId) => void;
  readonly onClearSelection: () => void;
  readonly onBatchCopy: () => void;
}

export function ClipboardFooter({
  copySepId,
  selectedCount,
  batchCopiedChars,
  onChangeCopySep,
  onClearSelection,
  onBatchCopy,
}: ClipboardFooterProps) {
  const copyLabel = selectedCount > 0 ? `まとめてコピー (${selectedCount}件)` : "まとめてコピー";

  return (
    <div className={styles.foot}>
      <div className={styles.sepRow}>
        <span className={styles.sepLabel}>区切り</span>
        <SegmentedControl
          options={COPY_SEPS}
          value={copySepId}
          ariaLabelPrefix="区切り"
          size="sm"
          onChange={onChangeCopySep}
        />
      </div>

      <div className={styles.footActions}>
        <Button
          aria-label="選択解除"
          disabled={selectedCount === 0}
          onClick={onClearSelection}
          className={styles.textBtn}
        >
          選択解除
        </Button>
        <Button
          aria-label="まとめてコピー"
          disabled={selectedCount === 0}
          onClick={onBatchCopy}
          className={styles.batchCopyBtn}
        >
          {maybe(
            <>
              <Icon icon={Layers} size={16} />
              <span>{copyLabel}</span>
            </>,
            (chars) => (
              <>
                <Icon icon={Check} size={16} stroke="bold" />
                <span>コピーしました · {chars}文字</span>
              </>
            ),
            batchCopiedChars,
          )}
        </Button>
      </div>
    </div>
  );
}
