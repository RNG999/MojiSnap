import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlignLeft, ChevronUp, ClipboardList, Compass, X } from "lucide-react";
import { DIR_MODES, type DirMode } from "../../../entities/ocr";
import type { Rect } from "../../../shared/model";
import * as styles from "./SelectionOverlay.css";

interface SelectionOverlayProps {
  readonly dir: DirMode;
  readonly historyCount: number;
  readonly onChangeDir: (next: DirMode) => void;
  readonly onSelectRect: (rect: Rect) => void;
  readonly onOpenClipboard: () => void;
  readonly onClose: () => void;
  readonly initialPanelOpen?: boolean;
  readonly previewRect?: Rect | null;
}

function computeRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

export function SelectionOverlay({
  dir,
  historyCount,
  onChangeDir,
  onSelectRect,
  onOpenClipboard,
  onClose,
  initialPanelOpen = false,
  previewRect = null,
}: SelectionOverlayProps) {
  const [panelOpen, setPanelOpen] = useState(initialPanelOpen);
  const [dragging, setDragging] = useState(false);
  const [guide, setGuide] = useState({ x: 0, y: 0, visible: false });
  const [rect, setRect] = useState<Rect | null>(previewRect);
  const [thumbReady, setThumbReady] = useState(false);
  const [thumbStyle, setThumbStyle] = useState({ width: 0, x: 0 });

  const startRef = useRef({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const segBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const dirLabel = DIR_MODES.find((m) => m.id === dir)?.label ?? "自動";

  useLayoutEffect(() => {
    const activeBtn = segBtnRefs.current[dir];
    if (activeBtn) {
      setThumbStyle({
        width: activeBtn.offsetWidth,
        x: activeBtn.offsetLeft,
      });
    }
  }, [dir]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setThumbReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (panelOpen) {
          setPanelOpen(false);
        } else {
          onClose();
        }
        return;
      }
      if (!draggingRef.current && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === "v" || e.key === "V") {
          e.preventDefault();
          e.stopPropagation();
          const idx = DIR_MODES.findIndex((m) => m.id === dir);
          const nextDir = DIR_MODES[(idx + 1) % DIR_MODES.length].id;
          onChangeDir(nextDir);
        } else if (e.key === "c" || e.key === "C") {
          e.preventDefault();
          e.stopPropagation();
          onOpenClipboard();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [dir, panelOpen, onChangeDir, onOpenClipboard, onClose]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) {
      return;
    }
    e.preventDefault();
    if (panelOpen) {
      setPanelOpen(false);
    }
    draggingRef.current = true;
    setDragging(true);
    startRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setGuide((g) => ({ ...g, visible: false }));
    setRect({ x: e.clientX, y: e.clientY, width: 0, height: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!draggingRef.current) {
      setGuide({ x: e.clientX, y: e.clientY, visible: true });
      return;
    }
    setRect(computeRect(startRef.current.x, startRef.current.y, e.clientX, e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!draggingRef.current) {
      return;
    }
    draggingRef.current = false;
    setDragging(false);
    const finalRect = computeRect(startRef.current.x, startRef.current.y, e.clientX, e.clientY);
    if (finalRect.width < 10 || finalRect.height < 10) {
      setRect(null);
      return;
    }
    onSelectRect(finalRect);
  };

  const handlePointerCancel = (): void => {
    draggingRef.current = false;
    setDragging(false);
    setRect(null);
  };

  const activeRect = previewRect ?? rect;
  const isBackdropClear = dragging || previewRect !== null;

  const nearBottom =
    activeRect !== null &&
    activeRect.y + activeRect.height + 34 > window.innerHeight &&
    activeRect.height > 36;

  return (
    <div className={styles.root}>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={() => {
          if (!draggingRef.current) {
            setGuide((g) => ({ ...g, visible: false }));
          }
        }}
        className={
          isBackdropClear ? `${styles.backdrop} ${styles.backdropDragging}` : styles.backdrop
        }
      />

      <div
        className={styles.guideX}
        style={{ top: guide.y, opacity: guide.visible && !dragging ? 1 : 0 }}
      />
      <div
        className={styles.guideY}
        style={{ left: guide.x, opacity: guide.visible && !dragging ? 1 : 0 }}
      />

      {activeRect && (
        <div
          className={styles.selection}
          style={{
            left: activeRect.x,
            top: activeRect.y,
            width: activeRect.width,
            height: activeRect.height,
          }}
        >
          <span className={styles.cornerTl} />
          <span className={styles.cornerTr} />
          <span className={styles.cornerBl} />
          <span className={styles.cornerBr} />
          <span
            className={
              nearBottom ? `${styles.sizeBadge} ${styles.sizeBadgeInside}` : styles.sizeBadge
            }
          >
            {Math.round(activeRect.width)} × {Math.round(activeRect.height)}
          </span>
        </div>
      )}

      <div
        onPointerDown={(e) => e.stopPropagation()}
        onPointerEnter={() => setGuide((g) => ({ ...g, visible: false }))}
        className={dragging ? `${styles.dock} ${styles.dockHidden}` : styles.dock}
      >
        <div className={panelOpen ? `${styles.panel} ${styles.panelOpen}` : styles.panel}>
          <div className={styles.seg}>
            <div
              className={
                thumbReady ? `${styles.segThumb} ${styles.segThumbReady}` : styles.segThumb
              }
              style={{
                width: thumbStyle.width,
                transform: `translateX(${thumbStyle.x}px)`,
              }}
            />
            {DIR_MODES.map((opt) => {
              const active = opt.id === dir;
              return (
                <button
                  key={opt.id}
                  ref={(el) => {
                    segBtnRefs.current[opt.id] = el;
                  }}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeDir(opt.id);
                  }}
                  className={active ? `${styles.segBtn} ${styles.segBtnActive}` : styles.segBtn}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className={styles.panelFoot}>
            <span>V: 切替</span>
            <span>C: 履歴</span>
            <span>Esc: 終了</span>
          </div>
        </div>

        <div className={panelOpen ? `${styles.pill} ${styles.pillOpen}` : styles.pill}>
          <button
            type="button"
            title="読み取りモードを切替 (V)"
            onClick={(e) => {
              e.stopPropagation();
              setPanelOpen((o) => !o);
            }}
            className={styles.modeBtn}
          >
            <span
              className={styles.dirIcon}
              style={{
                transform: dir === "v" ? "rotate(90deg)" : "rotate(0deg)",
              }}
            >
              {dir === "auto" ? (
                <Compass size={18} strokeWidth={1.9} />
              ) : (
                <AlignLeft size={18} strokeWidth={1.9} />
              )}
            </span>
            <span className={styles.summary}>{dirLabel}</span>
            <span
              className={styles.chevron}
              style={{
                transform: panelOpen ? "rotate(180deg)" : "rotate(0deg)",
              }}
            >
              <ChevronUp size={16} strokeWidth={2} />
            </span>
          </button>

          <button
            type="button"
            title="クリップボード履歴・連結 (C / Alt+Shift+V)"
            aria-label="クリップボード履歴"
            onClick={(e) => {
              e.stopPropagation();
              onOpenClipboard();
            }}
            className={styles.pillIconBtn}
          >
            <ClipboardList size={18} strokeWidth={1.8} />
            {historyCount > 0 && (
              <span className={styles.countDot}>{historyCount > 9 ? "9+" : historyCount}</span>
            )}
          </button>

          <button
            type="button"
            title="終了 (Esc)"
            aria-label="終了"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className={styles.pillCloseBtn}
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  );
}
