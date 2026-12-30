import { Check, Layers } from "lucide-react";
import { COPY_SEPS, type CopySepId } from "../../../entities/clip";
import { maybe, type Maybe } from "../../../shared/model";
import { Button, Icon, ToggleGroup } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface ClipboardFooterProps {
  readonly copySepId: CopySepId;
  readonly selectedCount: number;
  readonly batchCopiedChars: Maybe<number>;
  readonly onChangeCopySep: (id: CopySepId) => void;
  readonly onClearSelection: () => void;
  readonly onBatchCopy: () => void;
}

const SHORTCUT_HINTS = [
  { key: "↑↓", label: "移動" },
  { key: "Space", label: "選択" },
  { key: "Enter", label: "コピー" },
  { key: "P", label: "プレビュー" },
] as const;

export function ClipboardFooter({
  copySepId,
  selectedCount,
  batchCopiedChars,
  onChangeCopySep,
  onClearSelection,
  onBatchCopy,
}: ClipboardFooterProps) {
  const showBatchBar = selectedCount > 0 || batchCopiedChars.kind === "just";
  const copyLabel = selectedCount > 0 ? `まとめてコピー (${selectedCount}件)` : "まとめてコピー";

  return (
    <div className={styles.footWrap}>
      <div
        className={
          showBatchBar ? `${styles.footDrawer} ${styles.footDrawerOpen}` : styles.footDrawer
        }
        aria-hidden={!showBatchBar}
      >
        <div className={styles.footDrawerInner}>
          <div className={styles.foot}>
            <span className={styles.sepLabel}>区切り</span>
            <ToggleGroup
              options={COPY_SEPS}
              value={copySepId}
              ariaLabelPrefix="区切り"
              size="sm"
              onChange={onChangeCopySep}
            />

            <Button
              aria-label="選択解除"
              disabled={!showBatchBar}
              onClick={onClearSelection}
              className={styles.clearSelBtn}
            >
              選択解除
            </Button>
            <Button
              aria-label="まとめてコピー"
              disabled={!showBatchBar}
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
      </div>

      <div
        className={
          showBatchBar ? styles.footDrawer : `${styles.footDrawer} ${styles.footDrawerOpen}`
        }
        aria-hidden={showBatchBar}
      >
        <div className={styles.footDrawerInner}>
          <div className={styles.footHint}>
            {SHORTCUT_HINTS.map((hint) => (
              <span key={hint.key} className={styles.hintItem}>
                <kbd className={styles.hintKbd}>{hint.key}</kbd>
                <span>{hint.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
