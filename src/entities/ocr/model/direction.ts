export type DirMode = "auto" | "h" | "v";

export const DIR_MODES: ReadonlyArray<{
  readonly id: DirMode;
  readonly label: string;
}> = [
  { id: "auto", label: "自動" },
  { id: "h", label: "横書き" },
  { id: "v", label: "縦書き" },
];

export function isDirMode(value: unknown): value is DirMode {
  return DIR_MODES.some((m) => m.id === value);
}
