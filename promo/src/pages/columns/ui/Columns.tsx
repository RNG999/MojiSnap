import { STYLE_TOKENS } from "../../../shared/config";
import { NOOP } from "../../../shared/lib";
import type { ToastItem } from "../../../shared/model";
import { ExtensionUiScope, ToastStack } from "../../../shared/ui";

const DEMO_TOASTS: readonly ToastItem[] = [
  {
    id: "ok-1",
    kind: "ok",
    message: "コピーしました",
    meta: "184文字",
    leaving: false,
  },
];

export function ColumnsSlide() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "linear-gradient(135deg, #f2f5f9 0%, #e2e8f0 100%)",
        color: "#0f172a",
        fontFamily: STYLE_TOKENS.fontSans,
        padding: "46px 56px 50px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 28,
      }}
    >
      <div>
        <div
          style={{
            fontSize: 13,
            fontFamily: STYLE_TOKENS.fontMono,
            fontWeight: 600,
            color: "#64748b",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          Reading Order & Paragraph Merge
        </div>
        <h1
          style={{
            fontSize: 42,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.18,
            margin: 0,
          }}
        >
          2段組みも折り返し改行も、
          <span style={{ color: STYLE_TOKENS.brandBlue }}>自然な段落に復元</span>
        </h1>
      </div>

      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "1fr 56px 1fr",
          alignItems: "stretch",
          gap: 12,
        }}
      >
        <div
          style={{
            borderRadius: 16,
            background: "#ffffff",
            border: "1px solid rgba(15, 23, 42, 0.12)",
            boxShadow: "0 18px 44px rgba(15, 23, 42, 0.08)",
            padding: "24px 26px",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span
              style={{
                fontSize: 12,
                fontFamily: STYLE_TOKENS.fontMono,
                fontWeight: 700,
                color: "#64748b",
                background: "#f1f5f9",
                padding: "4px 10px",
                borderRadius: 6,
              }}
            >
              BEFORE — 2段組み PDF
            </span>
            <span style={{ fontSize: 12, fontFamily: STYLE_TOKENS.fontMono, color: "#94a3b8" }}>
              arxiv.org/pdf
            </span>
          </div>

          <div
            style={{
              flex: 1,
              border: "2px solid #60a5fa",
              borderRadius: 6,
              padding: "18px 18px",
              background: "rgba(96, 165, 250, 0.04)",
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 20,
              fontFamily: STYLE_TOKENS.fontSerif,
              fontSize: 13.5,
              lineHeight: 1.85,
              color: "#334155",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontFamily: STYLE_TOKENS.fontMono,
                  color: STYLE_TOKENS.brandBlue,
                  fontWeight: 700,
                  marginBottom: 6,
                }}
              >
                Column 1
              </div>
              <p style={{ margin: "0 0 12px" }}>
                日本語と英語が混在する2段組み文書でも、左カラムを上から下まで読み切ったあとに右カラムへ移ります。
              </p>
              <p style={{ margin: 0 }}>
                紙面幅による折り返し改行と段落区切りを幾何情報から判別します。
              </p>
            </div>
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontFamily: STYLE_TOKENS.fontMono,
                  color: STYLE_TOKENS.brandBlue,
                  fontWeight: 700,
                  marginBottom: 6,
                }}
              >
                Column 2
              </div>
              <p style={{ margin: "0 0 12px" }}>
                By combining line-spacing stats with inden-
                <br />
                tation cues, wrapped lines merge cleanly.
              </p>
              <p style={{ margin: 0 }}>確信度が低い行だけ自動で補正して再推論します。</p>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 9999,
              background: "#0f172a",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 10px 24px rgba(15, 23, 42, 0.2)",
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </div>
        </div>

        <div
          style={{
            borderRadius: 16,
            background: "#0f172a",
            color: "#f8fafc",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            boxShadow: "0 22px 54px rgba(15, 23, 42, 0.24)",
            padding: "24px 28px",
            display: "flex",
            flexDirection: "column",
            gap: 16,
            position: "relative",
            overflow: "hidden",
            transform: "translateZ(0)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span
              style={{
                fontSize: 12,
                fontFamily: STYLE_TOKENS.fontMono,
                fontWeight: 700,
                color: "#93c5fd",
                background: "rgba(96, 165, 250, 0.16)",
                padding: "4px 10px",
                borderRadius: 6,
              }}
            >
              AFTER — クリップボード出力
            </span>
            <span style={{ fontSize: 12, fontFamily: STYLE_TOKENS.fontMono, color: "#94a3b8" }}>
              XY-Cut + 段落結合
            </span>
          </div>

          <div
            style={{
              fontSize: 15,
              lineHeight: 1.85,
              color: "#e2e8f0",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <p style={{ margin: 0 }}>
              日本語と英語が混在する2段組み文書でも、左カラムを上から下まで読み切ったあとに右カラムへ移ります。紙面幅による折り返し改行と段落区切りを幾何情報から判別します。
            </p>
            <p style={{ margin: 0, color: "#cbd5e1" }}>
              By combining line-spacing stats with{" "}
              <span
                style={{
                  color: "#ffffff",
                  borderBottom: "1.5px solid #60a5fa",
                  paddingBottom: 1,
                }}
              >
                indentation
              </span>{" "}
              cues, wrapped lines merge cleanly. 確信度が低い行だけ自動で補正して再推論します。
            </p>
          </div>

          <ExtensionUiScope>
            <ToastStack items={DEMO_TOASTS} hidden={false} onCancel={NOOP} onClickOk={NOOP} />
          </ExtensionUiScope>
        </div>
      </div>
    </div>
  );
}
