import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Layers } from "lucide-react";
import { JOIN_SEPS, type JoinSepId } from "../../../entities/clip";
import * as styles from "./ClipboardPanel.css";

interface JoinFooterProps {
  readonly joinSepId: JoinSepId;
  readonly selectedCount: number;
  readonly joinCopiedChars: number | undefined;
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
  const [thumbReady, setThumbReady] = useState(false);
  const [thumbStyle, setThumbStyle] = useState({ width: 0, x: 0 });
  const sepBtnRefs = useRef<Record<string, HTMLButtonElement | undefined>>({});

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setThumbReady(true));
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  useLayoutEffect(() => {
    const activeBtn = sepBtnRefs.current[joinSepId];
    if (activeBtn) {
      setThumbStyle({ width: activeBtn.offsetWidth, x: activeBtn.offsetLeft });
    }
  }, [joinSepId]);

  return (
    <div className={styles.foot}>
      <div className={styles.sepRow}>
        <span className={styles.sepLabel}>連結の区切り</span>
        <div className={styles.sepGroup}>
          <div
            className={thumbReady ? `${styles.sepThumb} ${styles.sepThumbReady}` : styles.sepThumb}
            style={{
              width: thumbStyle.width,
              transform: `translateX(${thumbStyle.x}px)`,
            }}
          />
          {JOIN_SEPS.map((sep) => {
            const active = sep.id === joinSepId;
            return (
              <button
                key={sep.id}
                ref={(el) => {
                  sepBtnRefs.current[sep.id] = el ?? undefined;
                }}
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
          {joinCopiedChars !== undefined ? (
            <>
              <Check size={16} strokeWidth={2.2} />
              <span>コピーしました · {joinCopiedChars}文字</span>
            </>
          ) : (
            <>
              <Layers size={16} strokeWidth={2} />
              <span>
                {selectedCount > 0 ? `連結コピー (${selectedCount}件)` : "選択して連結コピー"}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
