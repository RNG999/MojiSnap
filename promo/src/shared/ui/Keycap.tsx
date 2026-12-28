import { STYLE_TOKENS } from "../config";

export function Keycap({ children }: { readonly children: string }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "5px 10px",
        borderRadius: 7,
        background: "#ffffff",
        border: "1px solid rgba(15, 23, 42, 0.14)",
        boxShadow: "0 2px 0 rgba(15, 23, 42, 0.08)",
        fontFamily: STYLE_TOKENS.fontMono,
        fontSize: 13,
        fontWeight: 600,
        color: "#1e293b",
      }}
    >
      {children}
    </span>
  );
}
