import type { Brand } from "./brand";
import type { Rect } from "./rect";

/** 0 以上 1 以下の実数（進捗率・確率・確信度など）を表す篩型 */
export type UnitInterval = Brand<number, "UnitInterval">;

/** 前後空白を除去した非空文字列を表す篩型 */
export type NonEmptyText = Brand<string, "NonEmptyText">;

/** base64 形式の安全な画像 data URL のみを許す篩型 */
export type SafeImageDataUrl = Brand<string, "SafeImageDataUrl">;

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/u;
const MAX_THUMB_DATA_URL_LENGTH = 2 * 1024 * 1024;

export const ZERO_UNIT: UnitInterval = 0 as UnitInterval;
export const ONE_UNIT: UnitInterval = 1 as UnitInterval;

export function clampUnitInterval(value: number): UnitInterval {
  if (!Number.isFinite(value) || value <= 0) {
    return ZERO_UNIT;
  }
  if (value >= 1) {
    return ONE_UNIT;
  }
  return value as UnitInterval;
}

export function toNonEmptyText(raw: string): NonEmptyText | null {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? (trimmed as NonEmptyText) : null;
}

export function toSafeImageDataUrl(raw: unknown): SafeImageDataUrl | "" {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_THUMB_DATA_URL_LENGTH) {
    return "";
  }
  return SAFE_IMAGE_DATA_URL_RE.test(raw) ? (raw as SafeImageDataUrl) : "";
}

export function isValidRect(raw: unknown): raw is Rect {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const r = raw as Partial<Rect>;
  return (
    typeof r.x === "number" &&
    Number.isFinite(r.x) &&
    typeof r.y === "number" &&
    Number.isFinite(r.y) &&
    typeof r.width === "number" &&
    Number.isFinite(r.width) &&
    r.width > 0 &&
    typeof r.height === "number" &&
    Number.isFinite(r.height) &&
    r.height > 0
  );
}
