import { asDevicePx, asModelPx, type DevicePx, type ModelPx } from "./brand";
import { just, nothing, type Maybe } from "./maybe";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface DeviceRect {
  readonly x: DevicePx;
  readonly y: DevicePx;
  readonly width: DevicePx;
  readonly height: DevicePx;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isValidRect(raw: unknown): raw is Rect {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  if (!("x" in raw && "y" in raw && "width" in raw && "height" in raw)) {
    return false;
  }
  return (
    isFiniteNumber(raw.x) &&
    isFiniteNumber(raw.y) &&
    isFiniteNumber(raw.width) &&
    raw.width > 0 &&
    isFiniteNumber(raw.height) &&
    raw.height > 0
  );
}

/** CSS px 座標を DPR スケーリングで物理 px（DeviceRect）へ変換し、画像境界内へ収める */
export function scaleCssRectToDevice(
  rect: Rect,
  dpr: number,
  bounds: { readonly width: number; readonly height: number },
): Maybe<DeviceRect> {
  const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const x = Math.max(0, Math.round(rect.x * scale));
  const y = Math.max(0, Math.round(rect.y * scale));
  const width = Math.min(bounds.width - x, Math.round(rect.width * scale));
  const height = Math.min(bounds.height - y, Math.round(rect.height * scale));
  if (width <= 0 || height <= 0) {
    return nothing();
  }
  return just({
    x: asDevicePx(x),
    y: asDevicePx(y),
    width: asDevicePx(width),
    height: asDevicePx(height),
  });
}

/** 物理 px（DevicePx）をモデル入力座標（ModelPx）へスケーリングする */
export function scaleDeviceToModel(px: DevicePx, modelSize: number, paddedSize: number): ModelPx {
  const safePad = Number.isFinite(paddedSize) && paddedSize > 0 ? paddedSize : 1;
  return asModelPx(Math.max(1, Math.round((px * modelSize) / safePad)));
}
