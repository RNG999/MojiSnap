import type { Rect } from "../../shared/model";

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

  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D Canvas コンテキストを取得できませんでした");
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas;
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
    const thumb = document.createElement("canvas");
    thumb.width = tw;
    thumb.height = th;
    const ctx = thumb.getContext("2d");
    if (!ctx) {
      return "";
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sourceCanvas, 0, 0, tw, th);
    return thumb.toDataURL("image/jpeg", 0.78);
  } catch {
    return "";
  }
}
