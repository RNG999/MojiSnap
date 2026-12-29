import { AlignLeft, ChevronUp, ClipboardList, Compass, X } from "lucide-react";
import { DIR_MODES, type DirMode } from "../../../entities/ocr";
import { just, maybe, nothing, type Maybe, type Rect } from "../../../shared/model";
import { vars } from "../../../shared/ui";
import * as styles from "./SelectionOverlay.css";

export interface GuideState {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

interface SelectionOverlayProps {
  readonly dir: DirMode;
  readonly historyCount: number;
  readonly panelOpen?: boolean;
  readonly dragging?: boolean;
  readonly guide?: GuideState;
  readonly rect?: Maybe<Rect>;
  readonly onChangeDir: (next: DirMode) => void;
  readonly onTogglePanel?: () => void;
  readonly onPointerDown?: (x: number, y: number) => void;
  readonly onPointerMove?: (x: number, y: number) => void;
  readonly onPointerUp?: (x: number, y: number) => void;
  readonly onPointerCancel?: () => void;
  readonly onHideGuide?: () => void;
  readonly onOpenClipboard: () => void;
  readonly onClose: () => void;
}

const DEFAULT_GUIDE: GuideState = { x: 0, y: 0, visible: false };

function cx(base: string, active: boolean, extra: string): string {
  return active ? `${base} ${extra}` : base;
}

function isNearBottom(activeRect: Rect): boolean {
  return activeRect.y + activeRect.height + 34 > window.innerHeight && activeRect.height > 36;
}

function formatHistoryBadge(count: number): Maybe<string> {
  if (count <= 0) {
    return nothing();
  }
  return just(count > 9 ? "9+" : String(count));
}

function DirectionIcon({ dir }: { readonly dir: DirMode }) {
  return (
    <span
      className={styles.dirIcon}
      style={{ transform: dir === "v" ? "rotate(90deg)" : "rotate(0deg)" }}
    >
      {dir === "auto" ? (
        <Compass size={18} strokeWidth={vars.icon.stroke.base} />
      ) : (
        <AlignLeft size={18} strokeWidth={vars.icon.stroke.base} />
      )}
    </span>
  );
}

const RETICLE_HALF = 9;

function Reticle({ x, y, visible }: GuideState) {
  return (
    <svg
      className={styles.reticle}
      width="19"
      height="19"
      viewBox="0 0 19 19"
      fill="none"
      style={{ left: x - RETICLE_HALF, top: y - RETICLE_HALF, opacity: visible ? 1 : 0 }}
    >
      <rect x="8" y="0" width="3" height="19" rx="1" fill={vars.color.backdrop.strong} />
      <rect x="0" y="8" width="19" height="3" rx="1" fill={vars.color.backdrop.strong} />
      <rect x="9" y="1" width="1" height="17" fill={vars.color.accent.hover} />
      <rect x="1" y="9" width="17" height="1" fill={vars.color.accent.hover} />
    </svg>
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
  panelOpen = false,
  dragging = false,
  guide = DEFAULT_GUIDE,
  rect = nothing(),
  onChangeDir,
  onTogglePanel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onHideGuide,
  onOpenClipboard,
  onClose,
}: SelectionOverlayProps) {
  const activeIdx = Math.max(
    0,
    DIR_MODES.findIndex((m) => m.id === dir),
  );
  const dirLabel = DIR_MODES[activeIdx]?.label ?? "自動";
  const isBackdropClear = dragging || rect.kind === "just";
  const badgeText = formatHistoryBadge(historyCount);
  const showGuide = guide.visible && !dragging;

  return (
    <div className={styles.root}>
      <div
        onPointerDown={(e) => {
          if (e.button !== 0) {
            return;
          }
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          onPointerDown?.(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => onPointerMove?.(e.clientX, e.clientY)}
        onPointerUp={(e) => onPointerUp?.(e.clientX, e.clientY)}
        onPointerCancel={() => onPointerCancel?.()}
        onPointerLeave={() => onHideGuide?.()}
        className={cx(styles.backdrop, isBackdropClear, styles.backdropDragging)}
      />

      <div className={styles.guideX} style={{ top: guide.y, opacity: showGuide ? 1 : 0 }} />
      <div className={styles.guideY} style={{ left: guide.x, opacity: showGuide ? 1 : 0 }} />

      {maybe(
        undefined,
        (activeRect) => (
          <SelectionBox rect={activeRect} />
        ),
        rect,
      )}

      <Reticle x={guide.x} y={guide.y} visible={guide.visible} />

      <div
        onPointerDown={(e) => e.stopPropagation()}
        onPointerEnter={() => onHideGuide?.()}
        className={cx(styles.dock, dragging, styles.dockHidden)}
      >
        <div className={cx(styles.panel, panelOpen, styles.panelOpen)}>
          <div className={styles.seg}>
            <div
              className={`${styles.segThumb} ${styles.segThumbReady}`}
              style={{
                width: `calc((100% - 6px) / ${DIR_MODES.length})`,
                transform: `translateX(${activeIdx * 100}%)`,
              }}
            />
            {DIR_MODES.map((opt) => (
              <button
                key={opt.id}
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
        </div>

        <div className={cx(styles.pill, panelOpen, styles.pillOpen)}>
          <button
            type="button"
            title="読み取りモードを切替 (V)"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePanel?.();
            }}
            className={styles.modeBtn}
          >
            <DirectionIcon dir={dir} />
            <span className={styles.summary}>{dirLabel}</span>
            <span
              className={styles.chevron}
              style={{ transform: panelOpen ? "rotate(180deg)" : "rotate(0deg)" }}
            >
              <ChevronUp size={16} strokeWidth={vars.icon.stroke.base} />
            </span>
          </button>

          <button
            type="button"
            title="クリップボード (C / Alt+Shift+V)"
            aria-label="クリップボード"
            onClick={(e) => {
              e.stopPropagation();
              onOpenClipboard();
            }}
            className={styles.pillIconBtn}
          >
            <ClipboardList size={18} strokeWidth={vars.icon.stroke.base} />
            {maybe(
              undefined,
              (text) => (
                <span className={styles.countDot}>{text}</span>
              ),
              badgeText,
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
            <X size={18} strokeWidth={vars.icon.stroke.base} />
          </button>
        </div>
      </div>
    </div>
  );
}
