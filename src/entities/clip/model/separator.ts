export type CopySepId = "blank" | "newline" | "none";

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
