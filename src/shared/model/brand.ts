declare const brandSymbol: unique symbol;

export type Brand<T, Tag extends string> = T & { readonly [brandSymbol]: Tag };

export type JobId = Brand<string, "JobId">;
export type ClipId = Brand<string, "ClipId">;
export type DevicePx = Brand<number, "DevicePx">;
export type ModelPx = Brand<number, "ModelPx">;

export function asJobId(raw: string): JobId {
  return raw as JobId;
}

export function isJobId(raw: unknown): raw is JobId {
  return typeof raw === "string" && raw.length > 0;
}

export function asClipId(raw: string): ClipId {
  return raw as ClipId;
}

export function isClipId(raw: unknown): raw is ClipId {
  return typeof raw === "string" && raw.length > 0;
}

export function asDevicePx(value: number): DevicePx {
  return value as DevicePx;
}

export function asModelPx(value: number): ModelPx {
  return value as ModelPx;
}
