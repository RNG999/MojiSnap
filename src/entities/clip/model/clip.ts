import { isRecord } from "../../../shared/lib/guard";
import { asClipId, toSafeImageDataUrl, type ClipId } from "../../../shared/model";

export interface ClipItem {
  readonly id: ClipId;
  readonly text: string;
  readonly thumb: string;
  readonly createdAt: number;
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
            thumb: typeof entry["thumb"] === "string" ? toSafeImageDataUrl(entry["thumb"]) : "",
            createdAt: entry["createdAt"],
          },
        ]
      : [],
  );
}
