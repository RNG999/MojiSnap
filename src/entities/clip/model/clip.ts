import { isRecord } from "../../../shared/lib/guard";
import {
  asClipId,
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

/** The shape kept in chrome.storage.local: a clip without a thumbnail stores "". */
export function toStoredClipItems(items: readonly ClipItem[]): readonly unknown[] {
  return items.map((item) => ({ ...item, thumb: fromMaybe<string>("", item.thumb) }));
}

export function parseClipItems(raw: unknown): readonly ClipItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): readonly ClipItem[] =>
    isRecord(entry) &&
    typeof entry["id"] === "string" &&
    typeof entry["text"] === "string" &&
    typeof entry["createdAt"] === "number"
      ? [
          {
            id: asClipId(entry["id"]),
            text: entry["text"],
            thumb: toSafeImageDataUrl(entry["thumb"]),
            createdAt: entry["createdAt"],
          },
        ]
      : [],
  );
}
