import { Check, Layers } from "lucide-react";
import { JOIN_SEPS, type JoinSepId } from "../../../entities/clip";
import { maybe, type Maybe } from "../../../shared/model";
import { vars } from "../../../shared/ui";
import * as styles from "./ClipboardPanel.css";

interface JoinFooterProps {
  readonly joinSepId: JoinSepId;
  readonly selectedCount: number;
  readonly joinCopiedChars: Maybe<number>;
  readonly onChangeJoinSep: (id: JoinSepId) => void;
  readonly onClearSelection: () => void;
  readonly onJoinCopy: () => void;
}

export function JoinFooter({
  joinSepId,
  selectedCount,
  joinCopiedChars,
  onChangeJoinSep,
  onClearSelection,
  onJoinCopy,
}: JoinFooterProps) {
  const activeIdx = Math.max(
    0,
    JOIN_SEPS.findIndex((sep) => sep.id === joinSepId),
  );
  const joinLabel = selectedCount > 0 ? `まとめてコピー (${selectedCount}件)` : "まとめてコピー";

  return (
    <div className={styles.foot}>
      <div className={styles.sepRow}>
        <span className={styles.sepLabel}>区切り</span>
        <div className={styles.sepGroup}>
          <div
            className={`${styles.sepThumb} ${styles.sepThumbReady}`}
            style={{
              width: `calc((100% - 4px) / ${JOIN_SEPS.length})`,
              transform: `translateX(${activeIdx * 100}%)`,
            }}
          />
          {JOIN_SEPS.map((sep) => {
            const active = sep.id === joinSepId;
            return (
              <button
                key={sep.id}
                type="button"
                onClick={() => onChangeJoinSep(sep.id)}
                className={active ? `${styles.sepBtn} ${styles.sepBtnActive}` : styles.sepBtn}
              >
                {sep.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.footActions}>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onClearSelection}
          className={styles.textBtn}
        >
          選択解除
        </button>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onJoinCopy}
          className={styles.joinBtn}
        >
          {maybe(
            <>
              <Layers size={16} strokeWidth={vars.icon.stroke.base} />
              <span>{joinLabel}</span>
            </>,
            (chars) => (
              <>
                <Check size={16} strokeWidth={vars.icon.stroke.bold} />
                <span>コピーしました · {chars}文字</span>
              </>
            ),
            joinCopiedChars,
          )}
        </button>
      </div>
    </div>
  );
}
