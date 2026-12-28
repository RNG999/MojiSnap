import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ClipboardList, Copy, Eye, Layers, Trash2, X } from "lucide-react";
import { JOIN_SEPS, type HistoryItem, type JoinSepId } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import { copyText, formatRelativeTime, formatSnippetParts } from "../../../shared/lib";
import * as styles from "./ClipboardPanel.css";

const RING_CIRCUMFERENCE = 2 * Math.PI * 5.5;

interface ClipboardPanelProps {
  readonly items: readonly HistoryItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly joinSepId: JoinSepId;
  readonly onChangeJoinSep: (id: JoinSepId) => void;
  readonly onCancelJob: (jobId: string) => void;
  readonly onDeleteItem: (id: string) => void;
  readonly onClearAll: () => void;
  readonly onClose: () => void;
}

export function ClipboardPanel({
  items,
  runningJobs,
  joinSepId,
  onChangeJoinSep,
  onCancelJob,
  onDeleteItem,
  onClearAll,
  onClose,
}: ClipboardPanelProps) {
  // 下に積む（古い→新しいの時系列順）で統一
  const orderedItems = useMemo(() => items.toSorted((a, b) => a.createdAt - b.createdAt), [items]);

  const [visible, setVisible] = useState(false);
  const [rawSelectedIds, setRawSelectedIds] = useState<string[]>([]);
  const selectedIds = useMemo(() => {
    const valid = new Set(orderedItems.map((it) => it.id));
    return rawSelectedIds.filter((id) => valid.has(id));
  }, [orderedItems, rawSelectedIds]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [joinCopiedChars, setJoinCopiedChars] = useState<number | null>(null);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);

  const previewItem = useMemo(
    () => (previewId ? (orderedItems.find((it) => it.id === previewId) ?? null) : null),
    [orderedItems, previewId],
  );

  const [thumbReady, setThumbReady] = useState(false);
  const [thumbStyle, setThumbStyle] = useState({ width: 0, x: 0 });
  const sepBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const listRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);
  const closingRef = useRef(false);

  const requestClose = useCallback((): void => {
    if (closingRef.current) {
      return;
    }
    closingRef.current = true;
    setVisible(false);
    setTimeout(onClose, 170);
  }, [onClose]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setVisible(true);
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
      requestAnimationFrame(() => setThumbReady(true));
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const totalListCount = orderedItems.length + runningJobs.length;

  useEffect(() => {
    const prev = prevCountRef.current;
    prevCountRef.current = totalListCount;
    if (totalListCount > prev && listRef.current) {
      listRef.current.scrollTo({
        top: listRef.current.scrollHeight,
        behavior: prev === 0 ? "instant" : "smooth",
      });
    }
  }, [totalListCount]);

  useLayoutEffect(() => {
    const activeBtn = sepBtnRefs.current[joinSepId];
    if (activeBtn) {
      setThumbStyle({
        width: activeBtn.offsetWidth,
        x: activeBtn.offsetLeft,
      });
    }
  }, [joinSepId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (zoomedImg !== null) {
          setZoomedImg(null);
        } else if (previewItem !== null) {
          setPreviewId(null);
        } else {
          requestClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [previewItem, requestClose, zoomedImg]);

  const orderMap = useMemo(() => {
    const map = new Map<string, number>();
    selectedIds.forEach((id, idx) => map.set(id, idx + 1));
    return map;
  }, [selectedIds]);

  const toggleSelect = (id: string): void => {
    setRawSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const togglePreview = (id: string): void => {
    setPreviewId((cur) => (cur === id ? null : id));
  };

  const handleCopyOne = async (item: HistoryItem): Promise<void> => {
    const ok = await copyText(item.text);
    if (ok) {
      setCopiedId(item.id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === item.id ? null : cur));
      }, 1100);
    }
  };

  const handleDeleteOne = (id: string): void => {
    setRemovingIds((prev) => new Set(prev).add(id));
    setTimeout(() => {
      onDeleteItem(id);
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 140);
  };

  const handleJoinCopy = async (): Promise<void> => {
    if (selectedIds.length === 0) {
      return;
    }
    const byId = new Map(orderedItems.map((it) => [it.id, it.text]));
    const sep = JOIN_SEPS.find((s) => s.id === joinSepId) ?? JOIN_SEPS[0];
    const joined = selectedIds
      .map((id) => byId.get(id))
      .filter((t): t is string => typeof t === "string")
      .join(sep.value);
    if (!joined) {
      return;
    }
    const ok = await copyText(joined);
    if (ok) {
      setJoinCopiedChars(joined.length);
      setTimeout(() => setJoinCopiedChars(null), 1400);
    }
  };

  return (
    <div className={styles.anchor}>
      {previewItem !== null && (
        <div className={styles.previewPane}>
          <div className={styles.head}>
            <div className={styles.headLeft}>
              <span className={styles.headTitle}>プレビュー</span>
              <span className={styles.count}>{previewItem.text.length}文字</span>
            </div>
            <div className={styles.headRight}>
              <button
                type="button"
                title="このテキストをコピー"
                aria-label="コピー"
                onClick={() => void handleCopyOne(previewItem)}
                className={styles.closeBtn}
              >
                {copiedId === previewItem.id ? (
                  <Check size={16} strokeWidth={2.2} />
                ) : (
                  <Copy size={15} strokeWidth={1.9} />
                )}
              </button>
              <button
                type="button"
                title="プレビューを閉じる (Esc)"
                aria-label="プレビューを閉じる"
                onClick={() => setPreviewId(null)}
                className={styles.closeBtn}
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>
          </div>

          <div className={styles.previewBody}>
            {previewItem.thumb && (
              <img
                src={previewItem.thumb}
                alt=""
                title="クリックして拡大"
                draggable={false}
                onClick={() => setZoomedImg(previewItem.thumb)}
                className={styles.previewImg}
              />
            )}
            <div className={styles.fullText}>{previewItem.text}</div>
          </div>
        </div>
      )}

      <div className={visible ? `${styles.panel} ${styles.panelVisible}` : styles.panel}>
        <div className={styles.head}>
          <div className={styles.headLeft}>
            <span className={styles.headIcon}>
              <ClipboardList size={16} strokeWidth={1.8} />
            </span>
            <span className={styles.headTitle}>クリップボード</span>
            <span className={styles.count}>{orderedItems.length}</span>
          </div>

          <div className={styles.headRight}>
            {orderedItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRawSelectedIds([]);
                  onClearAll();
                }}
                className={styles.textBtn}
              >
                すべて削除
              </button>
            )}
            <button
              type="button"
              title="閉じる (Esc)"
              aria-label="閉じる"
              onClick={requestClose}
              className={styles.closeBtn}
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </div>

        <div ref={listRef} className={styles.list}>
          {orderedItems.length === 0 && runningJobs.length === 0 ? (
            <div className={styles.empty}>
              <div className={styles.emptyTitle}>履歴はありません</div>
              <div className={styles.emptySub}>Alt+Shift+C で範囲選択するとここに追加されます</div>
            </div>
          ) : (
            <>
              {orderedItems.map((item) => {
                const order = orderMap.get(item.id) ?? 0;
                const isSelected = order > 0;
                const isPreviewing = previewItem?.id === item.id;
                const isRemoving = removingIds.has(item.id);
                const isCopied = copiedId === item.id;
                const { head, tail, truncated } = formatSnippetParts(item.text);

                const cardClass = [
                  styles.item,
                  isSelected ? styles.itemSelected : "",
                  isRemoving ? styles.itemRemoving : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <div key={item.id} className={cardClass}>
                    <div onClick={() => toggleSelect(item.id)} className={styles.itemRow}>
                      <span
                        className={
                          isSelected
                            ? `${styles.orderBadge} ${styles.orderBadgeSelected}`
                            : styles.orderBadge
                        }
                      >
                        {isSelected ? order : ""}
                      </span>

                      {item.thumb && (
                        <img
                          src={item.thumb}
                          alt=""
                          title="クリックして拡大"
                          draggable={false}
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoomedImg(item.thumb);
                          }}
                          className={styles.thumb}
                        />
                      )}

                      <div className={styles.itemBody}>
                        <div
                          className={
                            isSelected ? `${styles.snip} ${styles.snipSelected}` : styles.snip
                          }
                        >
                          {truncated ? (
                            <>
                              <span className={styles.snipHead}>{head}</span>
                              <span className={styles.snipDots}>…</span>
                              <span className={styles.snipTail}>{tail}</span>
                            </>
                          ) : (
                            <span className={styles.snipHead}>{head}</span>
                          )}
                        </div>
                        <div className={styles.itemMeta}>
                          {item.text.length}文字 · {formatRelativeTime(item.createdAt)}
                        </div>
                      </div>

                      <div
                        className={
                          isSelected || isPreviewing || isCopied
                            ? `${styles.itemActions} ${styles.itemActionsVisible}`
                            : styles.itemActions
                        }
                      >
                        <button
                          type="button"
                          title="プレビュー・全文を表示"
                          aria-label="プレビュー"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePreview(item.id);
                          }}
                          className={isPreviewing ? styles.iconBtnActive : styles.iconBtn}
                        >
                          <Eye size={15} strokeWidth={1.9} />
                        </button>

                        <button
                          type="button"
                          title="このテキストをコピー"
                          aria-label="コピー"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyOne(item);
                          }}
                          className={styles.iconBtn}
                        >
                          {isCopied ? (
                            <Check size={16} strokeWidth={2.2} />
                          ) : (
                            <Copy size={15} strokeWidth={1.9} />
                          )}
                        </button>

                        <button
                          type="button"
                          title="削除"
                          aria-label="削除"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteOne(item.id);
                          }}
                          className={styles.delBtn}
                        >
                          <Trash2 size={15} strokeWidth={1.9} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {runningJobs.map((job) => {
                const clamped = Math.max(0, Math.min(1, job.progress));
                const pct = Math.round(clamped * 100);
                return (
                  <div key={job.id} className={styles.runningRow}>
                    <span className={styles.runningIconSlot}>
                      <svg
                        className={
                          clamped > 0
                            ? styles.runningRing
                            : `${styles.runningRing} ${styles.runningRingIndeterminate}`
                        }
                        width="16"
                        height="16"
                        viewBox="0 0 14 14"
                        fill="none"
                      >
                        <circle
                          cx="7"
                          cy="7"
                          r="5.5"
                          stroke="rgba(255,255,255,0.18)"
                          strokeWidth="1.6"
                        />
                        <circle
                          className={styles.runningRingFill}
                          cx="7"
                          cy="7"
                          r="5.5"
                          stroke="#e4e4e7"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeDasharray={RING_CIRCUMFERENCE.toFixed(2)}
                          strokeDashoffset={(
                            RING_CIRCUMFERENCE * (clamped > 0 ? 1 - clamped : 0.72)
                          ).toFixed(2)}
                        />
                      </svg>
                    </span>
                    {job.thumb && (
                      <img
                        src={job.thumb}
                        alt=""
                        title="クリックして拡大"
                        draggable={false}
                        onClick={() => setZoomedImg(job.thumb)}
                        className={styles.thumb}
                      />
                    )}
                    <span className={styles.runningStatus}>{job.status}</span>
                    {pct > 0 && <span className={styles.runningPct}>{pct}%</span>}
                    <button
                      type="button"
                      title="このOCRをキャンセル"
                      aria-label="キャンセル"
                      onClick={() => onCancelJob(job.id)}
                      className={styles.iconBtn}
                    >
                      <X size={15} strokeWidth={2} />
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className={styles.foot}>
          <div className={styles.sepRow}>
            <span className={styles.sepLabel}>連結の区切り</span>
            <div className={styles.sepGroup}>
              <div
                className={
                  thumbReady ? `${styles.sepThumb} ${styles.sepThumbReady}` : styles.sepThumb
                }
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
                      sepBtnRefs.current[sep.id] = el;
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
              disabled={selectedIds.length === 0}
              onClick={() => setRawSelectedIds([])}
              className={styles.textBtn}
            >
              選択解除
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => void handleJoinCopy()}
              className={styles.joinBtn}
            >
              {joinCopiedChars !== null ? (
                <>
                  <Check size={16} strokeWidth={2.2} />
                  <span>コピーしました · {joinCopiedChars}文字</span>
                </>
              ) : (
                <>
                  <Layers size={16} strokeWidth={2} />
                  <span>
                    {selectedIds.length > 0
                      ? `連結コピー (${selectedIds.length}件)`
                      : "選択して連結コピー"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {zoomedImg !== null && (
        <div onClick={() => setZoomedImg(null)} className={styles.lightboxBackdrop}>
          <button
            type="button"
            title="閉じる (Esc)"
            aria-label="閉じる"
            onClick={(e) => {
              e.stopPropagation();
              setZoomedImg(null);
            }}
            className={styles.lightboxClose}
          >
            <X size={18} strokeWidth={2} />
          </button>
          <img
            src={zoomedImg}
            alt=""
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            className={styles.lightboxImg}
          />
        </div>
      )}
    </div>
  );
}
