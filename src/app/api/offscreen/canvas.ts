import {
  asDevicePx,
  nothing,
  scaleCssRectToDevice,
  type CaptureScale,
  type DeviceRect,
  toSafeImageDataUrl,
  type Maybe,
  type SafeImageDataUrl,
  type NonEmptyRect,
} from "../../../shared/model";

export interface NeedsDocument {
  readonly document: {
    readonly createElement: <Tag extends "canvas" | "img">(tag: Tag) => HTMLElementTagNameMap[Tag];
  };
}

const MAX_CROP_EDGE = 4096;
const MAX_CROP_PIXELS = 4096 * 4096;

function loadImage(dataUrl: string, env: NeedsDocument): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = env.document.createElement("img");
    img.addEventListener("load", () => resolve(img), { once: true });
    img.addEventListener(
      "error",
      () => reject(new Error("スクリーンショットの読み込みに失敗しました")),
      { once: true },
    );
    img.src = dataUrl;
  });
}

function drawHighQualityCanvas(
  source: CanvasImageSource,
  src: DeviceRect,
  dst: { readonly width: number; readonly height: number },
  env: NeedsDocument,
): HTMLCanvasElement {
  const canvas = env.document.createElement("canvas");
  canvas.width = dst.width;
  canvas.height = dst.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D Canvas コンテキストを取得できませんでした");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, src.x, src.y, src.width, src.height, 0, 0, dst.width, dst.height);
  return canvas;
}

export async function cropImage(
  dataUrl: string,
  rect: NonEmptyRect,
  scale: CaptureScale,
  env: NeedsDocument,
): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUrl, env);
  const deviceRect = scaleCssRectToDevice(rect, scale, {
    width: img.naturalWidth,
    height: img.naturalHeight,
  });
  if (deviceRect.kind === "nothing") {
    throw new Error("選択範囲が画像領域外です");
  }
  const src = deviceRect.value;
  const edgeScale = Math.min(1, MAX_CROP_EDGE / Math.max(src.width, src.height));
  const areaScale = Math.min(1, Math.sqrt(MAX_CROP_PIXELS / (src.width * src.height)));
  const fitScale = Math.min(edgeScale, areaScale);
  const dw = Math.max(1, Math.round(src.width * fitScale));
  const dh = Math.max(1, Math.round(src.height * fitScale));

  return drawHighQualityCanvas(img, src, { width: dw, height: dh }, env);
}

export function createThumbnailDataUrl(
  sourceCanvas: HTMLCanvasElement,
  maxEdge: number,
  env: NeedsDocument,
): Maybe<SafeImageDataUrl> {
  try {
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (sw <= 0 || sh <= 0) {
      return nothing();
    }
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));
    const thumb = drawHighQualityCanvas(
      sourceCanvas,
      { x: asDevicePx(0), y: asDevicePx(0), width: asDevicePx(sw), height: asDevicePx(sh) },
      { width: tw, height: th },
      env,
    );
    return toSafeImageDataUrl(thumb.toDataURL("image/jpeg", 0.78));
  } catch {
    return nothing();
  }
}
