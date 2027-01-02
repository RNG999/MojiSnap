import { isLiteral } from "../../../shared/lib/guard";

export const COPY_SEPS = [
  { id: "blank", label: "空行", value: "\n\n" },
  { id: "newline", label: "改行", value: "\n" },
  { id: "none", label: "なし", value: "" },
] as const satisfies ReadonlyArray<{
  readonly id: string;
  readonly label: string;
  readonly value: string;
}>;

export type CopySepId = (typeof COPY_SEPS)[number]["id"];

export const isCopySepId = isLiteral(...COPY_SEPS.map((s) => s.id));
