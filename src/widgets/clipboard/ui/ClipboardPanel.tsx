import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, ScanText, X } from "lucide-react";
import { JOIN_SEPS, type HistoryItem, type JoinSepId } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import { copyText } from "../../../shared/lib/clipboard";
import type { ClipId, JobId } from "../../../shared/model";
import * as styles from "./ClipboardPanel.css";
import { HistoryCard } from "./HistoryCard";
import { ImageLightbox } from "./ImageLightbox";
import { JoinFooter } from "./JoinFooter";
import { PreviewPane } from "./PreviewPane";
import { RunningJobRow } from "./RunningJobRow";

interface ClipboardPanelProps {
  readonly items: readonly HistoryItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly joinSepId: JoinSepId;
  readonly onChangeJoinSep: (id: JoinSepId) => void;
  readonly onCancelJob: (jobId: JobId) => void;
  readonly onDeleteItem: (id: ClipId) => void;
  readonly onClearAll: () => void;
  readonly onStartOcr: () => void;
  readonly onClose: () => void;
  readonly initialVisible?: boolean;
  readonly initialSelectedIds?: readonly ClipId[];
  readonly demoSelectedIds?: readonly ClipId[];
  readonly initialPreviewId?: ClipId;
  readonly demoJoinCopiedChars?: number;
}

export function ClipboardPanel({
  items,
  runningJobs,
  joinSepId,
  onChangeJoinSep,
  onCancelJob,
  onDeleteItem,
  onClearAll,
  onStartOcr,
  onClose,
  initialVisible = false,
  initialSelectedIds = [],
  demoSelectedIds,
  initialPreviewId,
  demoJoinCopiedChars,
}: ClipboardPanelProps) {
  const orderedItems = useMemo(() => items.toSorted((a, b) => a.createdAt - b.createdAt), [items]);

  const [visible, setVisible] = useState(initialVisible);
  const [rawSelectedIds, setRawSelectedIds] = useState<ClipId[]>(() => [...initialSelectedIds]);
  const selectedIds = useMemo(() => {
    const source = demoSelectedIds ?? rawSelectedIds;
    const valid = new Set(orderedItems.map((it) => it.id));
    return source.filter((id) => valid.has(id));
  }, [demoSelectedIds, orderedItems, rawSelectedIds]);
  const [previewId, setPreviewId] = useState<ClipId | undefined>(initialPreviewId);
  const [removingIds, setRemovingIds] = useState<Set<ClipId>>(() => new Set());
  const [copiedId, setCopiedId] = useState<ClipId | undefined>(undefined);
  const [joinCopiedChars, setJoinCopiedChars] = useState<number | undefined>(demoJoinCopiedChars);
  const [zoomedImg, setZoomedImg] = useState<string | undefined>(undefined);

  const effectivePreviewId = initialPreviewId ?? previewId;
  const effectiveJoinCopiedChars = demoJoinCopiedChars ?? joinCopiedChars;

  const previewItem = useMemo(
    () =>
      effectivePreviewId ? orderedItems.find((it) => it.id === effectivePreviewId) : undefined,
    [orderedItems, effectivePreviewId],
  );

  const listRef = useRef<HTMLDivElement | undefined>(undefined);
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (zoomedImg !== undefined) {
          setZoomedImg(undefined);
        } else if (previewItem !== undefined) {
          setPreviewId(undefined);
        } else {
          requestClose();
        }
        return;
      }
      if (
        zoomedImg === undefined &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key === "s" || e.key === "S")
      ) {
        e.preventDefault();
        e.stopPropagation();
        onStartOcr();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onStartOcr, previewItem, requestClose, zoomedImg]);

  const orderMap = useMemo(() => {
    const map = new Map<ClipId, number>();
    selectedIds.forEach((id, idx) => map.set(id, idx + 1));
    return map;
  }, [selectedIds]);

  const toggleSelect = (id: ClipId): void => {
    setRawSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const togglePreview = (id: ClipId): void => {
    setPreviewId((cur) => (cur === id ? undefined : id));
  };

  const handleCopyOne = async (item: HistoryItem): Promise<void> => {
    const ok = await copyText(item.text);
    if (ok) {
      setCopiedId(item.id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === item.id ? undefined : cur));
      }, 1100);
    }
  };

  const handleDeleteOne = (id: ClipId): void => {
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
      setTimeout(() => setJoinCopiedChars(undefined), 1400);
    }
  };

  return (
    <div className={styles.anchor}>
      {previewItem !== undefined && (
        <PreviewPane
          item={previewItem}
          isCopied={copiedId === previewItem.id}
          onCopy={(item) => void handleCopyOne(item)}
          onZoom={setZoomedImg}
          onClose={() => setPreviewId(undefined)}
        />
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
              title="範囲選択OCRを開始 (S / Alt+Shift+C)"
              aria-label="範囲選択OCRを開始"
              onClick={onStartOcr}
              className={styles.closeBtn}
            >
              <ScanText size={16} strokeWidth={1.9} />
            </button>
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

        <div
          ref={(el) => {
            listRef.current = el ?? undefined;
          }}
          className={styles.list}
        >
          {orderedItems.length === 0 && runningJobs.length === 0 ? (
            <div className={styles.empty}>
              <div className={styles.emptyTitle}>履歴はありません</div>
              <div className={styles.emptySub}>Alt+Shift+C で範囲選択するとここに追加されます</div>
            </div>
          ) : (
            <>
              {orderedItems.map((item) => (
                <HistoryCard
                  key={item.id}
                  item={item}
                  order={orderMap.get(item.id) ?? 0}
                  isPreviewing={previewItem?.id === item.id}
                  isRemoving={removingIds.has(item.id)}
                  isCopied={copiedId === item.id}
                  onToggleSelect={toggleSelect}
                  onTogglePreview={togglePreview}
                  onCopy={(it) => void handleCopyOne(it)}
                  onDelete={handleDeleteOne}
                  onZoom={setZoomedImg}
                />
              ))}
              {runningJobs.map((job) => (
                <RunningJobRow
                  key={job.id}
                  job={job}
                  onCancel={onCancelJob}
                  onZoom={setZoomedImg}
                />
              ))}
            </>
          )}
        </div>

        <JoinFooter
          joinSepId={joinSepId}
          selectedCount={selectedIds.length}
          joinCopiedChars={effectiveJoinCopiedChars}
          onChangeJoinSep={onChangeJoinSep}
          onClearSelection={() => setRawSelectedIds([])}
          onJoinCopy={() => void handleJoinCopy()}
        />
      </div>

      {zoomedImg !== undefined && (
        <ImageLightbox src={zoomedImg} onClose={() => setZoomedImg(undefined)} />
      )}
    </div>
  );
}
