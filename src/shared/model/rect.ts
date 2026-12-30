import { asDevicePx, asModelPx, type Brand, type DevicePx, type ModelPx } from "./brand";
import { matchKind } from "./match";
import { just, nothing, type Maybe } from "./maybe";
import { isFiniteNumber, isRecord } from "../lib/guard";
import { parseKinded } from "./parse";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export type CaptureScale =
  | { readonly kind: "viewport"; readonly size: Size }
  | { readonly kind: "dpr"; readonly dpr: number };

export interface DeviceRect {
  readonly x: DevicePx;
  readonly y: DevicePx;
  readonly width: DevicePx;
  readonly height: DevicePx;
}

function hasNumbers<K extends string>(
  raw: unknown,
  keys: readonly K[],
): raw is { readonly [P in K]: number } {
  return isRecord(raw) && keys.every((key) => isFiniteNumber(raw[key]));
}

/** The shape of a Rect; whether it has an area to capture is isNonEmptyRect's question. */
export function isRect(raw: unknown): raw is Rect {
  return hasNumbers(raw, ["x", "y", "width", "height"]);
}

/** A Rect with an area: the only kind that can be captured and cropped. */
export type NonEmptyRect = Brand<Rect, "NonEmptyRect">;

export function isNonEmptyRect(raw: unknown): raw is NonEmptyRect {
  return isRect(raw) && raw.width > 0 && raw.height > 0;
}

function isSize(raw: unknown): raw is Size {
  return hasNumbers(raw, ["width", "height"]);
}

export function isCaptureScale(raw: unknown): raw is CaptureScale {
  const parsed = parseKinded<CaptureScale>(raw, {
    viewport: { size: isSize },
    dpr: { dpr: isFiniteNumber },
  });
  return parsed.kind === "just";
}

/**
 * CSS px 座標を物理 px（DeviceRect）へ変換し、画像境界内へ収める。
 * CaptureScale が viewport の場合は実画像サイズとの比率（bounds / size）から厳密に算出し、
 * DevTools モバイルエミュレーション等の擬似 DPR ずれを回避する。
 */
export function scaleCssRectToDevice(
  rect: Rect,
  scale: CaptureScale,
  bounds: Size,
): Maybe<DeviceRect> {
  const { sx, sy } = matchKind<CaptureScale, { readonly sx: number; readonly sy: number }>(scale, {
    viewport: ({ size }) => ({
      sx: isFiniteNumber(size.width) && size.width > 0 ? bounds.width / size.width : 1,
      sy: isFiniteNumber(size.height) && size.height > 0 ? bounds.height / size.height : 1,
    }),
    dpr: ({ dpr }) => {
      const s = isFiniteNumber(dpr) && dpr > 0 ? dpr : 1;
      return { sx: s, sy: s };
    },
  });
  const x = Math.max(0, Math.round(rect.x * sx));
  const y = Math.max(0, Math.round(rect.y * sy));
  const width = Math.min(bounds.width - x, Math.round(rect.width * sx));
  const height = Math.min(bounds.height - y, Math.round(rect.height * sy));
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
