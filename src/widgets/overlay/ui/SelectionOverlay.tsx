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
  readonly clipCount: number;
  readonly panelOpen?: boolean;
  readonly dragging?: boolean;
  readonly guide?: GuideState;
  readonly rect?: Maybe<Rect>;
  readonly viewportHeight?: number;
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

const SIZE_BADGE_BOTTOM_CLEARANCE = 34;
const SIZE_BADGE_MIN_INSIDE_HEIGHT = 36;

function isNearBottom(activeRect: Rect, viewportHeight: number): boolean {
  return (
    activeRect.y + activeRect.height + SIZE_BADGE_BOTTOM_CLEARANCE > viewportHeight &&
    activeRect.height > SIZE_BADGE_MIN_INSIDE_HEIGHT
  );
}

function formatClipBadge(count: number): Maybe<string> {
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

const RETICLE_SIZE = 19;
const RETICLE_HALF = (RETICLE_SIZE - 1) / 2;
const RETICLE_OUTLINE_WIDTH = 3;
const RETICLE_OUTLINE_OFFSET = RETICLE_HALF - 1;
const RETICLE_LINE_INSET = 1;
const RETICLE_LINE_LENGTH = RETICLE_SIZE - RETICLE_LINE_INSET * 2;

function Reticle({ x, y, visible }: GuideState) {
  return (
    <svg
      className={styles.reticle}
      width={RETICLE_SIZE}
      height={RETICLE_SIZE}
      viewBox={`0 0 ${RETICLE_SIZE} ${RETICLE_SIZE}`}
      fill="none"
      style={{ left: x - RETICLE_HALF, top: y - RETICLE_HALF, opacity: visible ? 1 : 0 }}
    >
      <rect
        x={RETICLE_OUTLINE_OFFSET}
        y={0}
        width={RETICLE_OUTLINE_WIDTH}
        height={RETICLE_SIZE}
        rx={1}
        fill={vars.color.backdrop.strong}
      />
      <rect
        x={0}
        y={RETICLE_OUTLINE_OFFSET}
        width={RETICLE_SIZE}
        height={RETICLE_OUTLINE_WIDTH}
        rx={1}
        fill={vars.color.backdrop.strong}
      />
      <rect
        x={RETICLE_HALF}
        y={RETICLE_LINE_INSET}
        width={1}
        height={RETICLE_LINE_LENGTH}
        fill={vars.color.accent.hover}
      />
      <rect
        x={RETICLE_LINE_INSET}
        y={RETICLE_HALF}
        width={RETICLE_LINE_LENGTH}
        height={1}
        fill={vars.color.accent.hover}
      />
    </svg>
  );
}

function SelectionBox({
  rect,
  viewportHeight,
}: {
  readonly rect: Rect;
  readonly viewportHeight: number;
}) {
  const nearBottom = isNearBottom(rect, viewportHeight);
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
  clipCount,
  panelOpen = false,
  dragging = false,
  guide = DEFAULT_GUIDE,
  rect = nothing(),
  viewportHeight = 0,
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
  const badgeText = formatClipBadge(clipCount);
  const showGuide = guide.visible && !dragging;

  return (
    <div
      className={styles.root}
      onPointerMove={(e) => e.stopPropagation()}
      onMouseMove={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
    >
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
          <SelectionBox rect={activeRect} viewportHeight={viewportHeight} />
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
                width: `calc((100% - 2 * ${styles.segPadVar}) / ${DIR_MODES.length})`,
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
