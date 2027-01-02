import { isLiteral } from "../../../shared/lib/guard";

export const DIR_MODES = [
  { id: "auto", label: "自動" },
  { id: "h", label: "横書き" },
  { id: "v", label: "縦書き" },
] as const satisfies ReadonlyArray<{ readonly id: string; readonly label: string }>;

export type DirMode = (typeof DIR_MODES)[number]["id"];

export const isDirMode = isLiteral(...DIR_MODES.map((m) => m.id));
