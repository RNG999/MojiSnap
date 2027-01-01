export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && Boolean(value);
}

/** A record made by an object literal or from JSON: no class, no array, no function stands behind it. */
export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || !prototype;
}
