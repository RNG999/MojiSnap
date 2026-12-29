export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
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
