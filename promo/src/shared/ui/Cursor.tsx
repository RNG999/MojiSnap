export function Cursor({
  x,
  y,
  kind = "crosshair",
  clicking = false,
  opacity = 1,
}: {
  readonly x: number;
  readonly y: number;
  readonly kind?: "crosshair" | "pointer";
  readonly clicking?: boolean;
  readonly opacity?: number;
}) {
  if (opacity <= 0.01) {
    return null;
  }

  const baseTransform = kind === "crosshair" ? "translate(-12px, -12px)" : "translate(-2px, -2px)";

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        opacity,
        pointerEvents: "none",
        zIndex: 2147483647,
        transform: clicking ? `${baseTransform} scale(0.86)` : baseTransform,
        filter: "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.28))",
      }}
    >
      {clicking && (
        <span
          style={{
            position: "absolute",
            left: -8,
            top: -8,
            width: 24,
            height: 24,
            borderRadius: 9999,
            border: "2px solid rgba(96, 165, 250, 0.85)",
          }}
        />
      )}
      {kind === "crosshair" ? (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M12 2v7M12 15v7M2 12h7M15 12h7" stroke="#ffffff" strokeWidth="2.8" />
          <path d="M12 2v7M12 15v7M2 12h7M15 12h7" stroke="#18181b" strokeWidth="1.4" />
          <circle cx="12" cy="12" r="1.5" fill="#60a5fa" />
        </svg>
      ) : (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path
            d="M4 2.5 19.5 11.2 12.6 13.3 9.4 20.2 4 2.5Z"
            fill="#18181b"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}
