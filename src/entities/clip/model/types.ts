import type { ClipId } from "../../../shared/model";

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
