import { isLiteral } from "../../../shared/lib/guard";

export const WRITING_MODES = [
  { id: "auto", label: "自動" },
  { id: "h", label: "横書き" },
  { id: "v", label: "縦書き" },
] as const satisfies ReadonlyArray<{ readonly id: string; readonly label: string }>;

export type WritingMode = (typeof WRITING_MODES)[number]["id"];

export const isWritingMode = isLiteral(...WRITING_MODES.map((m) => m.id));
