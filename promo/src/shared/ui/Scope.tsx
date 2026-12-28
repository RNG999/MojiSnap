import type { ReactNode } from "react";
import { EXTENSION_UI_CSS, themeClass } from "../../../.generated/extension/ui.mjs";

export function ExtensionUiScope({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className={`mojisnap-real-ui ${themeClass}`}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <style>{EXTENSION_UI_CSS}</style>
      {children}
    </div>
  );
}
