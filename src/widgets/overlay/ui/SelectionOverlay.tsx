import { AlignLeft, ChevronUp, ClipboardList, Compass, X } from "lucide-react";
import { DIR_MODES, type DirMode } from "../../../entities/ocr";
import { just, maybe, nothing, type Dispatch, type Maybe, type Rect } from "../../../shared/model";
import { Button, Icon, ToggleGroup, vars } from "../../../shared/ui";
import * as styles from "./SelectionOverlay.css";

export interface GuideState {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

export type OverlayMsg =
  | { readonly kind: "ChangeDir"; readonly dir: DirMode }
  | { readonly kind: "TogglePanel" }
  | { readonly kind: "PointerDown"; readonly x: number; readonly y: number }
  | { readonly kind: "PointerMove"; readonly x: number; readonly y: number }
  | { readonly kind: "PointerUp"; readonly x: number; readonly y: number }
  | { readonly kind: "PointerCancel" }
  | { readonly kind: "HideGuide" }
  | { readonly kind: "OpenClipboard" }
  | { readonly kind: "Close" };

export interface SelectionOverlayProps {
  readonly dir: DirMode;
  readonly clipCount: number;
  readonly panelOpen: boolean;
  readonly dragging: boolean;
  readonly guide: GuideState;
  readonly rect: Maybe<Rect>;
  readonly viewportHeight: number;
}

interface Wired {
  readonly shown: SelectionOverlayProps;
  readonly dispatch: Dispatch<OverlayMsg>;
}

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
      {dir === "auto" ? <Icon icon={Compass} size={18} /> : <Icon icon={AlignLeft} size={18} />}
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

export function SelectionOverlay({ shown, dispatch }: Wired) {
  const { dir, clipCount, panelOpen, dragging, guide, rect, viewportHeight } = shown;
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
          if (!e.isPrimary || e.button !== 0) {
            return;
          }
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          dispatch({ kind: "PointerDown", x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => {
          if (e.isPrimary) {
            dispatch({ kind: "PointerMove", x: e.clientX, y: e.clientY });
          }
        }}
        onPointerUp={(e) => {
          if (e.isPrimary) {
            dispatch({ kind: "PointerUp", x: e.clientX, y: e.clientY });
          }
        }}
        onPointerCancel={() => dispatch({ kind: "PointerCancel" })}
        onPointerLeave={() => dispatch({ kind: "HideGuide" })}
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
        onPointerEnter={() => dispatch({ kind: "HideGuide" })}
        className={cx(styles.dock, dragging, styles.dockHidden)}
      >
        <div className={cx(styles.panel, panelOpen, styles.panelOpen)}>
          <ToggleGroup
            options={DIR_MODES}
            value={dir}
            ariaLabelPrefix="読み取りモード"
            size="md"
            stopPropagation
            onChange={(next) => dispatch({ kind: "ChangeDir", dir: next })}
          />
        </div>

        <div className={cx(styles.pill, panelOpen, styles.pillOpen)}>
          <Button
            title="読み取りモードを切替 (V)"
            aria-label="読み取りモードを切替"
            onClick={(e) => {
              e.stopPropagation();
              dispatch({ kind: "TogglePanel" });
            }}
            className={styles.modeBtn}
          >
            <DirectionIcon dir={dir} />
            <span className={styles.summary}>{dirLabel}</span>
            <span
              className={styles.chevron}
              style={{ transform: panelOpen ? "rotate(180deg)" : "rotate(0deg)" }}
            >
              <Icon icon={ChevronUp} size={16} />
            </span>
          </Button>

          <Button
            title="クリップボード (C / Alt+Shift+V)"
            aria-label="クリップボード"
            onClick={(e) => {
              e.stopPropagation();
              dispatch({ kind: "OpenClipboard" });
            }}
            className={styles.pillIconBtn}
          >
            <Icon icon={ClipboardList} size={18} />
            {maybe(
              undefined,
              (text) => (
                <span className={styles.countDot}>{text}</span>
              ),
              badgeText,
            )}
          </Button>

          <Button
            title="終了 (Esc)"
            aria-label="終了"
            onClick={(e) => {
              e.stopPropagation();
              dispatch({ kind: "Close" });
            }}
            className={styles.pillCloseBtn}
          >
            <Icon icon={X} size={18} />
          </Button>
        </div>
      </div>
    </div>
  );
}
