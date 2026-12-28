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
  readonly previewRect?: Rect;
}

function computeRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

function nextDirMode(current: DirMode): DirMode {
  const idx = DIR_MODES.findIndex((m) => m.id === current);
  return DIR_MODES[(idx + 1) % DIR_MODES.length].id;
}

function isNearBottom(activeRect: Rect | undefined): boolean {
  return (
    activeRect !== undefined &&
    activeRect.y + activeRect.height + 34 > window.innerHeight &&
    activeRect.height > 36
  );
}

function formatHistoryBadge(count: number): string | undefined {
  if (count <= 0) {
    return undefined;
  }
  return count > 9 ? "9+" : String(count);
}

function cx(base: string, active: boolean, extra: string): string {
  return active ? `${base} ${extra}` : base;
}

function DirectionIcon({ dir }: { readonly dir: DirMode }) {
  return (
    <span
      className={styles.dirIcon}
      style={{ transform: dir === "v" ? "rotate(90deg)" : "rotate(0deg)" }}
    >
      {dir === "auto" ? (
        <Compass size={18} strokeWidth={1.9} />
      ) : (
        <AlignLeft size={18} strokeWidth={1.9} />
      )}
    </span>
  );
}

function SelectionBox({ rect }: { readonly rect: Rect }) {
  const nearBottom = isNearBottom(rect);
  return (
    <div
      className={styles.selection}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      <span className={styles.cornerTl} />
      <span className={styles.cornerTr} />
      <span className={styles.cornerBl} />
      <span className={styles.cornerBr} />
      <span className={cx(styles.sizeBadge, nearBottom, styles.sizeBadgeInside)}>
        {Math.round(rect.width)} × {Math.round(rect.height)}
      </span>
    </div>
  );
}

export function SelectionOverlay({
  dir,
  historyCount,
  onChangeDir,
  onSelectRect,
  onOpenClipboard,
  onClose,
  initialPanelOpen = false,
  previewRect,
}: SelectionOverlayProps) {
  const [panelOpen, setPanelOpen] = useState(initialPanelOpen);
  const [dragging, setDragging] = useState(false);
  const [guide, setGuide] = useState({ x: 0, y: 0, visible: false });
  const [rect, setRect] = useState<Rect | undefined>(previewRect);
  const [thumbReady, setThumbReady] = useState(false);
  const [thumbStyle, setThumbStyle] = useState({ width: 0, x: 0 });

  const startRef = useRef({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const segBtnRefs = useRef<Record<string, HTMLButtonElement | undefined>>({});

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
      if (draggingRef.current || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const lower = e.key.toLowerCase();
      if (lower === "v") {
        e.preventDefault();
        e.stopPropagation();
        onChangeDir(nextDirMode(dir));
      } else if (lower === "c") {
        e.preventDefault();
        e.stopPropagation();
        onOpenClipboard();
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
      setRect(undefined);
      return;
    }
    onSelectRect(finalRect);
  };

  const handlePointerCancel = (): void => {
    draggingRef.current = false;
    setDragging(false);
    setRect(undefined);
  };

  const activeRect = previewRect ?? rect;
  const isBackdropClear = dragging || previewRect !== undefined;
  const badgeText = formatHistoryBadge(historyCount);
  const showGuide = guide.visible && !dragging;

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
        className={cx(styles.backdrop, isBackdropClear, styles.backdropDragging)}
      />

      <div className={styles.guideX} style={{ top: guide.y, opacity: showGuide ? 1 : 0 }} />
      <div className={styles.guideY} style={{ left: guide.x, opacity: showGuide ? 1 : 0 }} />

      {activeRect && <SelectionBox rect={activeRect} />}

      <div
        onPointerDown={(e) => e.stopPropagation()}
        onPointerEnter={() => setGuide((g) => ({ ...g, visible: false }))}
        className={cx(styles.dock, dragging, styles.dockHidden)}
      >
        <div className={cx(styles.panel, panelOpen, styles.panelOpen)}>
          <div className={styles.seg}>
            <div
              className={cx(styles.segThumb, thumbReady, styles.segThumbReady)}
              style={{
                width: thumbStyle.width,
                transform: `translateX(${thumbStyle.x}px)`,
              }}
            />
            {DIR_MODES.map((opt) => (
              <button
                key={opt.id}
                ref={(el) => {
                  segBtnRefs.current[opt.id] = el ?? undefined;
                }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeDir(opt.id);
                }}
                className={cx(styles.segBtn, opt.id === dir, styles.segBtnActive)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className={styles.panelFoot}>
            <span>V: 切替</span>
            <span>C: 履歴</span>
            <span>Esc: 終了</span>
          </div>
        </div>

        <div className={cx(styles.pill, panelOpen, styles.pillOpen)}>
          <button
            type="button"
            title="読み取りモードを切替 (V)"
            onClick={(e) => {
              e.stopPropagation();
              setPanelOpen((o) => !o);
            }}
            className={styles.modeBtn}
          >
            <DirectionIcon dir={dir} />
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
            {badgeText && <span className={styles.countDot}>{badgeText}</span>}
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
