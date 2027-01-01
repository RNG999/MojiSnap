import { isArray, isRecord } from "../../../shared/lib/guard";
import {
  isClipId,
  fromMaybe,
  toSafeImageDataUrl,
  type ClipId,
  type Maybe,
  type SafeImageDataUrl,
} from "../../../shared/model";

export interface ClipItem {
  readonly id: ClipId;
  readonly text: string;
  readonly thumb: Maybe<SafeImageDataUrl>;
  readonly createdAt: number;
}

/**
 * A clip as chrome.storage.local keeps it; a clip without a thumbnail stores "". Users already
 * have data in this shape, so a change here needs parseClipItems to keep reading the old one.
 */
interface StoredClipItem {
  readonly id: string;
  readonly text: string;
  readonly thumb: string;
  readonly createdAt: number;
}

export function toStoredClipItems(items: readonly ClipItem[]): readonly StoredClipItem[] {
  return items.map((item) => ({ ...item, thumb: fromMaybe<string>("", item.thumb) }));
}

export function parseClipItems(raw: unknown): readonly ClipItem[] {
  if (!isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): readonly ClipItem[] =>
    isRecord(entry) &&
    isClipId(entry["id"]) &&
    typeof entry["text"] === "string" &&
    typeof entry["createdAt"] === "number"
      ? [
          {
            id: entry["id"],
            text: entry["text"],
            thumb: toSafeImageDataUrl(entry["thumb"]),
            createdAt: entry["createdAt"],
          },
        ]
      : [],
  );
}
