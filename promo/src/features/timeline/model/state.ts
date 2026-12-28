import { Easing, interpolate } from "remotion";
import { clampRatio } from "../../../shared/lib";
import type { Rect, ToastItem } from "../../../shared/model";

export const PAGE4_RECT: Rect = { x: 740, y: 148, width: 256, height: 576 };
export const PAGE5_RECT: Rect = { x: 712, y: 148, width: 312, height: 576 };

export interface TimelineState {
  readonly isPage4: boolean;
  readonly showNote: boolean;
  readonly showOutro: boolean;
  readonly showClipboard: boolean;
  readonly showPreview: boolean;
  readonly copiedJoined: number | null;
  readonly overlayRect: Rect | null;
  readonly overlayHistoryCount: number;
  readonly pageTurnProgress: number;
  readonly pasteOpacity: number;
  readonly pasteY: number;
  readonly outroOpacity: number;
  readonly caption: string;
  readonly url: string;
  readonly toasts: readonly ToastItem[];
}

export function computeTimeline(
  frame: number,
  firstChars: number,
  secondChars: number,
  joinedChars: number,
): TimelineState {
  const drag1 = interpolate(frame, [12, 60], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const pageTurnProgress = interpolate(frame, [115, 138], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const drag2 = interpolate(frame, [145, 195], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const ocrProgress = interpolate(frame, [208, 240], [0.1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const pasteOpacity = interpolate(frame, [408, 424], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const pasteY = interpolate(frame, [408, 424], [10, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const outroOpacity = interpolate(frame, [475, 495], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const isPage4 = frame < 115;
  const showOverlay1 = frame < 75;
  const showOverlay2 = frame >= 138 && frame < 208;
  const showToast1 = frame >= 75 && frame < 115;
  const showProgressToast2 = frame >= 208 && frame < 242;
  const showOkToast2 = frame >= 242 && frame < 270;
  const showClipboard = frame >= 270 && frame < 390;
  const showNote = frame >= 390 && frame < 475;
  const showOutro = frame >= 475;

  const overlayRect: Rect | null = showOverlay1
    ? {
        x: PAGE4_RECT.x,
        y: PAGE4_RECT.y,
        width: 48 + drag1 * (PAGE4_RECT.width - 48),
        height: 48 + drag1 * (PAGE4_RECT.height - 48),
      }
    : showOverlay2
      ? {
          x: PAGE5_RECT.x,
          y: PAGE5_RECT.y,
          width: 48 + drag2 * (PAGE5_RECT.width - 48),
          height: 48 + drag2 * (PAGE5_RECT.height - 48),
        }
      : null;

  const toasts: ToastItem[] = showToast1
    ? [
        {
          id: "ok-1",
          kind: "ok",
          message: "コピーしました",
          meta: `${firstChars}文字`,
          leaving: false,
        },
      ]
    : showProgressToast2
      ? [
          {
            id: "job-2",
            kind: "progress",
            message: "OCR認識中...",
            meta: `${Math.round(ocrProgress * 100)}%`,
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
              meta: `${secondChars}文字`,
              leaving: false,
            },
          ]
        : [];

  const caption =
    frame < 115
      ? "1. ページ末尾の引用をドラッグでスナップ（p.4）"
      : frame < 270
        ? "2. 次のページへ移動して、続きをスナップ（p.5）"
        : frame < 390
          ? "3. Alt + Shift + V — 選んだ順で 1 つに連結コピー"
          : "4. 読書メモへ 1 回で貼り付け完了";

  const url = showNote
    ? "notes.local/reading-log.md"
    : isPage4
      ? "reader.example.jp/book/04"
      : "reader.example.jp/book/05";

  return {
    isPage4,
    showNote,
    showOutro,
    showClipboard,
    showPreview: frame >= 300,
    copiedJoined: frame >= 340 ? joinedChars : null,
    overlayRect,
    overlayHistoryCount: showOverlay1 ? 0 : 1,
    pageTurnProgress,
    pasteOpacity,
    pasteY,
    outroOpacity,
    caption,
    url,
    toasts,
  };
}
