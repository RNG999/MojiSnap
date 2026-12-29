import { just, nothing, type Maybe } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";
import { getCtx2d } from "./canvas";

const MIN_LINE_THICKNESS_PX = 6;
const MIN_VISIBLE_CONTRAST = 18;
const SAMPLE_SIZE = 32;

let sampleCtx: Maybe<CanvasRenderingContext2D> = nothing();

function getSampleCtx(): CanvasRenderingContext2D {
  if (sampleCtx.kind === "just") {
    return sampleCtx.value;
  }
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = SAMPLE_SIZE;
  sampleCanvas.height = SAMPLE_SIZE;
  const ctx = getCtx2d(sampleCanvas, true);
  sampleCtx = just(ctx);
  return ctx;
}

export function isVisibleBoxSize(width: number, height: number): boolean {
  return Math.min(width, height) >= MIN_LINE_THICKNESS_PX;
}

export function hasVisibleContrast(sourceCanvas: HTMLCanvasElement, box: DetectedBox): boolean {
  const sx = Math.max(0, Math.floor(box.x1));
  const sy = Math.max(0, Math.floor(box.y1));
  const sw = Math.min(sourceCanvas.width - sx, Math.ceil(box.x2 - sx));
  const sh = Math.min(sourceCanvas.height - sy, Math.ceil(box.y2 - sy));
  if (sw <= 0 || sh <= 0) {
    return false;
  }

  const ctx = getSampleCtx();
  ctx.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const rgba = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;

  const pixelCount = SAMPLE_SIZE * SAMPLE_SIZE;
  const luma = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const p = i * 4;
    luma[i] = Math.round(
      0.299 * (rgba[p] ?? 0) + 0.587 * (rgba[p + 1] ?? 0) + 0.114 * (rgba[p + 2] ?? 0),
    );
  }
  const sorted = luma.toSorted();

  const p05 = sorted[Math.floor(pixelCount * 0.05)] ?? 0;
  const p95 = sorted[Math.floor(pixelCount * 0.95)] ?? 0;
  return p95 - p05 >= MIN_VISIBLE_CONTRAST;
}

export function hasVisibleCanvasContrast(sourceCanvas: HTMLCanvasElement): boolean {
  return hasVisibleContrast(sourceCanvas, {
    x1: 0,
    y1: 0,
    x2: sourceCanvas.width,
    y2: sourceCanvas.height,
    w: sourceCanvas.width,
    h: sourceCanvas.height,
    cx: sourceCanvas.width * 0.5,
    cy: sourceCanvas.height * 0.5,
    score: 1,
  });
}
