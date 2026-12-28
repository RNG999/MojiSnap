import { SAMPLE_CLIPS, SAMPLE_PARAGRAPHS, STYLE_TOKENS } from "../../../shared/config";
import { NOOP } from "../../../shared/lib";
import { BrowserFrame, ClipboardPanel, SamplePassage } from "../../../shared/ui";

export function ClipboardSlide() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "linear-gradient(135deg, #f6f2ea 0%, #ebe4d7 100%)",
        color: "#18181b",
        fontFamily: STYLE_TOKENS.fontSans,
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        padding: "44px 60px 0",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 20,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 13,
              fontFamily: STYLE_TOKENS.fontMono,
              fontWeight: 600,
              color: "#78716c",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            Clipboard & Multi-Join
          </div>
          <h1
            style={{
              fontSize: 38,
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineHeight: 1.18,
              margin: 0,
              whiteSpace: "nowrap",
            }}
          >
            ページをまたぐ引用も、
            <span style={{ color: STYLE_TOKENS.brandBlue }}>選んだ順で連結コピー</span>
          </h1>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 14px",
            borderRadius: 10,
            background: "rgba(255, 255, 255, 0.78)",
            border: "1px solid rgba(24, 24, 27, 0.1)",
            fontSize: 13.5,
            color: "#57534e",
            fontWeight: 500,
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          <span>空行・改行・なしを切替</span>
          <span style={{ color: "#d6d3d1" }}>|</span>
          <span style={{ fontFamily: STYLE_TOKENS.fontMono, color: "#18181b", fontWeight: 600 }}>
            Alt + Shift + V
          </span>
        </div>
      </div>

      <div style={{ marginTop: 28, flex: 1, position: "relative" }}>
        <BrowserFrame
          url="reader.example.jp/book/04"
          style={{
            width: "100%",
            height: 620,
            borderRadius: "16px 16px 0 0",
            boxShadow: "0 -4px 48px rgba(24, 24, 27, 0.12)",
          }}
          overlay={
            <div
              style={{
                position: "absolute",
                inset: 0,
                transform: "scale(1.16)",
                transformOrigin: "bottom right",
              }}
            >
              <ClipboardPanel
                items={SAMPLE_CLIPS}
                runningJobs={[]}
                joinSepId="blank"
                initialVisible
                initialSelectedIds={[SAMPLE_CLIPS[0].id, SAMPLE_CLIPS[1].id]}
                initialPreviewId={SAMPLE_CLIPS[1].id}
                onChangeJoinSep={NOOP}
                onCancelJob={NOOP}
                onDeleteItem={NOOP}
                onClearAll={NOOP}
                onStartOcr={NOOP}
                onClose={NOOP}
              />
            </div>
          }
        >
          <SamplePassage
            paragraphs={[SAMPLE_PARAGRAPHS[0]]}
            fontSize={22}
            height={440}
            opacity={0.42}
            padding="46px 68px"
          />
        </BrowserFrame>
      </div>
    </div>
  );
}
