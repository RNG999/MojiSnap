import { Easing, interpolate, spring } from "remotion";
import { clampRatio, just } from "../../../shared/lib";
import type { Rect, ToastItem } from "../../../shared/model";

export const PAGE42_RECT: Rect = { x: 706, y: 146, width: 324, height: 576 };
export const PAGE43_RECT: Rect = { x: 706, y: 146, width: 324, height: 576 };

// ブラウザビューポート（1776x872）内の右下 ClipboardPanel（396x460, right:20, bottom:20）上のクリック座標
const CLIP_ITEM1_POS = { x: 1470, y: 472 } as const;
const CLIP_ITEM2_POS = { x: 1470, y: 528 } as const;
const CLIP_JOIN_BTN_POS = { x: 1590, y: 826 } as const;

export interface CursorState {
  readonly x: number;
  readonly y: number;
  readonly kind: "crosshair" | "pointer";
  readonly clicking: boolean;
  readonly opacity: number;
}

export interface TimelineState {
  readonly isPage42: boolean;
  readonly showNote: boolean;
  readonly showOutro: boolean;
  readonly showClipboard: boolean;
  readonly selectedClipCount: 0 | 1 | 2;
  readonly showPreview: boolean;
  readonly batchCopiedChars: number | null;
  readonly overlayRect: Rect | null;
  readonly overlayClipCount: number;
  readonly cursor: CursorState | null;
  readonly cameraScale: number;
  readonly cameraOrigin: string;
  readonly pageTurnProgress: number;
  readonly pasteFlash: number;
  readonly caretVisible: boolean;
  readonly pasted: boolean;
  readonly outroOpacity: number;
  readonly caption: string;
  readonly toasts: readonly ToastItem[];
}

export function computeTimeline(
  frame: number,
  fps: number,
  firstChars: number,
  secondChars: number,
  batchChars: number,
): TimelineState {
  // Phase 1 (0..116): p.42 固定カメラでドラッグ選択 → コピー完了
  const drag1 = interpolate(frame, [16, 64], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  // Phase 2 (116..270): p.43 へページめくり → 固定カメラでドラッグ選択 → OCR → コピー完了
  const pageTurnProgress = spring({
    frame: Math.max(0, frame - 116),
    fps,
    config: { damping: 24, stiffness: 110, mass: 0.9 },
  });
  const drag2 = interpolate(frame, [148, 196], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const ocrProgress = interpolate(frame, [206, 238], [0.1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Phase 3 (270..418): クリップボード操作（ここだけ 1 回ゆっくり右下へ寄る）
  const showClipboard = frame >= 270 && frame < 418;
  const zoomClipboard = interpolate(frame, [272, 298, 404, 418], [1, 1.15, 1.15, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  // クリップボード内のポインター移動（1件目 -> 2件目 -> まとめてコピーボタン）
  const moveToItem1 = interpolate(frame, [282, 300], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const moveToItem2 = interpolate(frame, [312, 326], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const moveToJoin = interpolate(frame, [342, 362], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });

  // Phase 4 (418..510): プレーンテキストメモ — キャレット点滅 -> そのままペースト
  const showNote = frame >= 418 && frame < 510;
  const pasted = frame >= 442;
  const pasteFlash = interpolate(frame, [442, 446, 466], [0, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const caretVisible = Math.floor(frame / 14) % 2 === 0;

  // Phase 5 (510..570): エンディング
  const showOutro = frame >= 510;
  const outroOpacity = interpolate(frame, [510, 532], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const isPage42 = frame < 116;
  const showOverlay1 = frame < 76;
  const showOverlay2 = frame >= 140 && frame < 206;
  const showToast1 = frame >= 76 && frame < 116;
  const showProgressToast2 = frame >= 206 && frame < 240;
  const showOkToast2 = frame >= 240 && frame < 270;

  const overlayRect: Rect | null = showOverlay1
    ? {
        x: PAGE42_RECT.x,
        y: PAGE42_RECT.y,
        width: 36 + drag1 * (PAGE42_RECT.width - 36),
        height: 36 + drag1 * (PAGE42_RECT.height - 36),
      }
    : showOverlay2
      ? {
          x: PAGE43_RECT.x,
          y: PAGE43_RECT.y,
          width: 36 + drag2 * (PAGE43_RECT.width - 36),
          height: 36 + drag2 * (PAGE43_RECT.height - 36),
        }
      : null;

  let cursor: CursorState | null = null;
  if (overlayRect) {
    cursor = {
      x: overlayRect.x + overlayRect.width,
      y: overlayRect.y + overlayRect.height,
      kind: "crosshair",
      clicking: false,
      opacity: 1,
    };
  } else if (showClipboard && frame >= 282 && frame < 392) {
    const startX = 1320;
    const startY = 470;
    const x =
      frame < 312
        ? startX + moveToItem1 * (CLIP_ITEM1_POS.x - startX)
        : frame < 342
          ? CLIP_ITEM1_POS.x + moveToItem2 * (CLIP_ITEM2_POS.x - CLIP_ITEM1_POS.x)
          : CLIP_ITEM2_POS.x + moveToJoin * (CLIP_JOIN_BTN_POS.x - CLIP_ITEM2_POS.x);
    const y =
      frame < 312
        ? startY + moveToItem1 * (CLIP_ITEM1_POS.y - startY)
        : frame < 342
          ? CLIP_ITEM1_POS.y + moveToItem2 * (CLIP_ITEM2_POS.y - CLIP_ITEM1_POS.y)
          : CLIP_ITEM2_POS.y + moveToJoin * (CLIP_JOIN_BTN_POS.y - CLIP_ITEM2_POS.y);
    const clicking =
      (frame >= 302 && frame <= 307) ||
      (frame >= 328 && frame <= 333) ||
      (frame >= 364 && frame <= 369);
    cursor = { x, y, kind: "pointer", clicking, opacity: 1 };
  }

  const selectedClipCount: 0 | 1 | 2 = frame >= 330 ? 2 : frame >= 304 ? 1 : 0;

  const toasts: ToastItem[] = showToast1
    ? [
        {
          id: "ok-1",
          kind: "ok",
          message: "コピーしました",
          meta: just(`${firstChars}文字`),
          leaving: false,
        },
      ]
    : showProgressToast2
      ? [
          {
            id: "job-2",
            kind: "progress",
            message: "OCR認識中...",
            meta: just(`${Math.round(ocrProgress * 100)}%`),
            progress: clampRatio(ocrProgress),
            cancellable: true,
            leaving: false,
          },
        ]
      : showOkToast2
        ? [
            {
              id: "ok-2",
              kind: "ok",
              message: "コピーしました",
              meta: just(`${secondChars}文字`),
              leaving: false,
            },
          ]
        : [];

  const caption =
    frame < 116
      ? "範囲を選んでコピー"
      : frame < 270
        ? "次のページも続けてコピー"
        : frame < 418
          ? "選んでまとめてコピー"
          : "そのまま貼り付け";

  return {
    isPage42,
    showNote,
    showOutro,
    showClipboard,
    selectedClipCount,
    showPreview: frame >= 332,
    batchCopiedChars: frame >= 366 ? batchChars : null,
    overlayRect,
    overlayClipCount: showOverlay1 ? 1 : 2,
    cursor,
    cameraScale: showClipboard ? zoomClipboard : 1,
    cameraOrigin: "88% 90%",
    pageTurnProgress,
    pasteFlash,
    caretVisible,
    pasted,
    outroOpacity,
    caption,
    toasts,
  };
}
