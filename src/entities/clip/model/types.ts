import { asClipId, toSafeImageDataUrl, type ClipId } from "../../../shared/model";

export type JoinSepId = "blank" | "newline" | "none";

export interface HistoryItem {
  readonly id: ClipId;
  readonly text: string;
  readonly thumb: string;
  readonly createdAt: number;
}

export const JOIN_SEPS: ReadonlyArray<{
  readonly id: JoinSepId;
  readonly label: string;
  readonly value: string;
}> = [
  { id: "blank", label: "空行", value: "\n\n" },
  { id: "newline", label: "改行", value: "\n" },
  { id: "none", label: "なし", value: "" },
];

export function isJoinSepId(value: unknown): value is JoinSepId {
  return JOIN_SEPS.some((s) => s.id === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && Boolean(value);
}

export function parseHistoryItems(raw: unknown): readonly HistoryItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): readonly HistoryItem[] =>
    isRecord(entry) &&
    typeof entry.id === "string" &&
    typeof entry.text === "string" &&
    typeof entry.createdAt === "number"
      ? [
          {
            id: asClipId(entry.id),
            text: entry.text,
            thumb: typeof entry.thumb === "string" ? toSafeImageDataUrl(entry.thumb) : "",
            createdAt: entry.createdAt,
          },
        ]
      : [],
  );
}
