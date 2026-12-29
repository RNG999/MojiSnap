import type { Rect } from "../../../shared/model";

const MAX_CROP_EDGE = 4096;
const MAX_CROP_PIXELS = 4096 * 4096;

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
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
  src: Rect,
  dst: Readonly<{ width: number; height: number }>,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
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
  rect: Rect,
  dpr: number,
): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUrl);
  const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;

  const sx = Math.max(0, Math.round(rect.x * scale));
  const sy = Math.max(0, Math.round(rect.y * scale));
  const sw = Math.min(img.naturalWidth - sx, Math.round(rect.width * scale));
  const sh = Math.min(img.naturalHeight - sy, Math.round(rect.height * scale));

  if (sw <= 0 || sh <= 0) {
    throw new Error("選択範囲が画像領域外です");
  }

  const edgeScale = Math.min(1, MAX_CROP_EDGE / Math.max(sw, sh));
  const areaScale = Math.min(1, Math.sqrt(MAX_CROP_PIXELS / (sw * sh)));
  const fitScale = Math.min(edgeScale, areaScale);
  const dw = Math.max(1, Math.round(sw * fitScale));
  const dh = Math.max(1, Math.round(sh * fitScale));

  return drawHighQualityCanvas(
    img,
    { x: sx, y: sy, width: sw, height: sh },
    { width: dw, height: dh },
  );
}

export function createThumbnailDataUrl(sourceCanvas: HTMLCanvasElement, maxEdge = 960): string {
  try {
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (sw <= 0 || sh <= 0) {
      return "";
    }
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));
    const thumb = drawHighQualityCanvas(
      sourceCanvas,
      { x: 0, y: 0, width: sw, height: sh },
      { width: tw, height: th },
    );
    return thumb.toDataURL("image/jpeg", 0.78);
  } catch {
    return "";
  }
}
