import type { LucideIcon } from "lucide-react";
import { vars } from "../tokens.css";

export type IconStroke = "thin" | "base" | "bold";

export interface IconProps {
  readonly icon: LucideIcon;
  readonly size?: number;
  readonly stroke?: IconStroke;
}

export function Icon({ icon: Glyph, size = 16, stroke = "base" }: IconProps) {
  return <Glyph size={size} strokeWidth={vars.icon.stroke[stroke]} />;
}
