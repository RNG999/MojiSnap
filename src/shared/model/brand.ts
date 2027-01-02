declare const brandSymbol: unique symbol;

export type Brand<T, Tag extends string> = T & { readonly [brandSymbol]: Tag };

export type JobId = Brand<string, "JobId">;
export type ClipId = Brand<string, "ClipId">;
export type DevicePx = Brand<number, "DevicePx">;
export type ModelPx = Brand<number, "ModelPx">;

/** A string the compiler can see is not empty: a literal, or a template with a fixed part. */
type NonEmpty<S extends string> = string extends S ? never : S extends "" ? never : S;

export function asJobId<const S extends string>(raw: S & NonEmpty<S>): JobId {
  const id: string = raw;
  return id as JobId;
}

export function isJobId(raw: unknown): raw is JobId {
  return typeof raw === "string" && raw.length > 0;
}

export function asClipId<const S extends string>(raw: S & NonEmpty<S>): ClipId {
  const id: string = raw;
  return id as ClipId;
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
