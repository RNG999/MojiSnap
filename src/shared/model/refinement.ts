import type { Brand } from "./brand";

/** 0 以上 1 以下の実数（進捗率・確率・確信度など）を表す篩型 */
export type UnitInterval = Brand<number, "UnitInterval">;

/** 前後空白を除去した非空文字列を表す篩型 */
export type NonEmptyText = Brand<string, "NonEmptyText">;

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
