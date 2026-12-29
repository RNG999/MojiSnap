import { asClipId, toSafeImageDataUrl, type ClipId } from "../../../shared/model";

export type CopySepId = "blank" | "newline" | "none";

export interface ClipItem {
  readonly id: ClipId;
  readonly text: string;
  readonly thumb: string;
  readonly createdAt: number;
}

export const COPY_SEPS: ReadonlyArray<{
  readonly id: CopySepId;
  readonly label: string;
  readonly value: string;
}> = [
  { id: "blank", label: "空行", value: "\n\n" },
  { id: "newline", label: "改行", value: "\n" },
  { id: "none", label: "なし", value: "" },
];

export function isCopySepId(value: unknown): value is CopySepId {
  return COPY_SEPS.some((s) => s.id === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && Boolean(value);
}

export function parseClipItems(raw: unknown): readonly ClipItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): readonly ClipItem[] =>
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
