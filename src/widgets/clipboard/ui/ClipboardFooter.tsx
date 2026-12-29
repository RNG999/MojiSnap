import { Check, Layers } from "lucide-react";
import { COPY_SEPS, type CopySepId } from "../../../entities/clip";
import { maybe, type Maybe } from "../../../shared/model";
import { Button, vars } from "../../../shared/ui";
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
  const activeIdx = Math.max(
    0,
    COPY_SEPS.findIndex((sep) => sep.id === copySepId),
  );
  const copyLabel = selectedCount > 0 ? `まとめてコピー (${selectedCount}件)` : "まとめてコピー";

  return (
    <div className={styles.foot}>
      <div className={styles.sepRow}>
        <span className={styles.sepLabel}>区切り</span>
        <div className={styles.sepGroup}>
          <div
            className={`${styles.sepThumb} ${styles.sepThumbReady}`}
            style={{
              width: `calc((100% - 2 * ${styles.sepPadVar}) / ${COPY_SEPS.length})`,
              transform: `translateX(${activeIdx * 100}%)`,
            }}
          />
          {COPY_SEPS.map((sep) => {
            const active = sep.id === copySepId;
            return (
              <Button
                key={sep.id}
                aria-label={`区切り: ${sep.label}`}
                onClick={() => onChangeCopySep(sep.id)}
                className={active ? `${styles.sepBtn} ${styles.sepBtnActive}` : styles.sepBtn}
              >
                {sep.label}
              </Button>
            );
          })}
        </div>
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
              <Layers size={16} strokeWidth={vars.icon.stroke.base} />
              <span>{copyLabel}</span>
            </>,
            (chars) => (
              <>
                <Check size={16} strokeWidth={vars.icon.stroke.bold} />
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
