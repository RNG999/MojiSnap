import { nothing, type Maybe } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";

/** Canvases that are made once and drawn over again, so that a line does not cost a new one. */
export interface LineScratch {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
}

export interface ScratchCanvases {
  sample: Maybe<CanvasRenderingContext2D>;
  line: Maybe<LineScratch>;
}

export function createScratchCanvases(): ScratchCanvases {
  return { sample: nothing(), line: nothing() };
}

export interface CanvasEnv {
  readonly document: { readonly createElement: (tag: "canvas") => HTMLCanvasElement };
  readonly scratch: ScratchCanvases;
}

export function getCtx2d(
  canvas: HTMLCanvasElement,
  willReadFrequently = false,
): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { willReadFrequently });
  if (!ctx) {
    throw new Error("2D Canvas コンテキストを取得できませんでした");
  }
  return ctx;
}

export function detectDarkBackground(canvas: HTMLCanvasElement, env: CanvasEnv): boolean {
  const sample = env.document.createElement("canvas");
  sample.width = 32;
  sample.height = 32;
  const ctx = getCtx2d(sample, true);
  ctx.drawImage(canvas, 0, 0, 32, 32);
  const data = ctx.getImageData(0, 0, 32, 32).data;
  let darkCount = 0;
  const total = 32 * 32;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const lum = 0.299 * (data[p] ?? 0) + 0.587 * (data[p + 1] ?? 0) + 0.114 * (data[p + 2] ?? 0);
    if (lum < 128) {
      darkCount++;
    }
  }
  return darkCount / total > 0.55;
}

export function cropLineCanvas(
  sourceCanvas: HTMLCanvasElement,
  box: DetectedBox,
  isVertical: boolean,
  pad: number,
  env: CanvasEnv,
): HTMLCanvasElement {
  const sx = Math.max(0, Math.floor(box.x1 - pad));
  const sy = Math.max(0, Math.floor(box.y1 - pad));
  const ex = Math.min(sourceCanvas.width, Math.ceil(box.x2 + pad));
  const ey = Math.min(sourceCanvas.height, Math.ceil(box.y2 + pad));
  const sw = Math.max(1, ex - sx);
  const sh = Math.max(1, ey - sy);

  const lineCanvas = env.document.createElement("canvas");
  if (isVertical) {
    lineCanvas.width = sh;
    lineCanvas.height = sw;
    const ctx = getCtx2d(lineCanvas);
    ctx.translate(0, sw);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return lineCanvas;
  }
  lineCanvas.width = sw;
  lineCanvas.height = sh;
  const ctx = getCtx2d(lineCanvas);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return lineCanvas;
}
