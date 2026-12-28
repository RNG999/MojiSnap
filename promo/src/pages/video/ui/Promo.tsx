import { AbsoluteFill, useCurrentFrame } from "remotion";
import { PAGE4_RECT, PAGE5_RECT, computeTimeline } from "../../../features/timeline";
import {
  JOINED_SAMPLE_CHARS,
  SAMPLE_CLIPS,
  SAMPLE_PARAGRAPHS,
  STYLE_TOKENS,
} from "../../../shared/config";
import { NOOP } from "../../../shared/lib";
import { BrowserFrame, ClipboardPanel, SelectionOverlay, ToastStack } from "../../../shared/ui";
import { NoteScene } from "./Note";
import { OutroScene } from "./Outro";

const FIRST_TEXT = SAMPLE_PARAGRAPHS[0];
const SECOND_TEXT = SAMPLE_PARAGRAPHS[1];

export function PromoVideo() {
  const frame = useCurrentFrame();
  const state = computeTimeline(frame, FIRST_TEXT.length, SECOND_TEXT.length, JOINED_SAMPLE_CHARS);

  const overlayNode = state.overlayRect ? (
    <SelectionOverlay
      dir="auto"
      historyCount={state.overlayHistoryCount}
      previewRect={state.overlayRect}
      onChangeDir={NOOP}
      onSelectRect={NOOP}
      onOpenClipboard={NOOP}
      onClose={NOOP}
    />
  ) : state.toasts.length > 0 ? (
    <ToastStack items={state.toasts} hidden={false} onCancel={NOOP} onClickOk={NOOP} />
  ) : state.showClipboard ? (
    <ClipboardPanel
      items={SAMPLE_CLIPS.slice(0, 2)}
      runningJobs={[]}
      joinSepId="blank"
      initialVisible
      initialSelectedIds={[SAMPLE_CLIPS[0].id, SAMPLE_CLIPS[1].id]}
      initialPreviewId={state.showPreview ? SAMPLE_CLIPS[1].id : null}
      demoJoinCopiedChars={state.copiedJoined}
      onChangeJoinSep={NOOP}
      onCancelJob={NOOP}
      onDeleteItem={NOOP}
      onClearAll={NOOP}
      onStartOcr={NOOP}
      onClose={NOOP}
    />
  ) : null;

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(135deg, #f3f6fa 0%, #e4ebf4 100%)",
        color: "#0f172a",
        fontFamily: STYLE_TOKENS.fontSans,
        padding: "44px 72px 52px",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      {state.showOutro ? (
        <OutroScene opacity={state.outroOpacity} />
      ) : (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.02em" }}>MojiSnap</div>
            <div style={{ fontSize: 19, color: "#334155", fontWeight: 600 }}>{state.caption}</div>
          </div>

          <BrowserFrame url={state.url} style={{ flex: 1 }} overlay={overlayNode}>
            {state.showNote ? (
              <NoteScene
                firstText={FIRST_TEXT}
                secondText={SECOND_TEXT}
                joinedChars={JOINED_SAMPLE_CHARS}
                opacity={state.pasteOpacity}
                translateY={state.pasteY}
              />
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  background: "#f7f1e3",
                  color: "#2c241d",
                  position: "relative",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: (state.isPage4 ? PAGE4_RECT.x : PAGE5_RECT.x) + 20,
                    top: PAGE4_RECT.y + 18,
                    width: (state.isPage4 ? PAGE4_RECT.width : PAGE5_RECT.width) - 40,
                    height: PAGE4_RECT.height - 36,
                    writingMode: "vertical-rl",
                    fontFamily: STYLE_TOKENS.fontSerif,
                    fontSize: 30,
                    lineHeight: 2.2,
                    letterSpacing: "0.06em",
                    display: "flex",
                    justifyContent: "flex-start",
                    opacity: state.isPage4 ? 1 : state.pageTurnProgress,
                    transform: state.isPage4
                      ? "none"
                      : `translateX(${(1 - state.pageTurnProgress) * -28}px)`,
                  }}
                >
                  <p style={{ margin: 0 }}>　{state.isPage4 ? FIRST_TEXT : SECOND_TEXT}</p>
                </div>

                <div
                  style={{
                    position: "absolute",
                    left: 32,
                    bottom: 24,
                    fontFamily: STYLE_TOKENS.fontMono,
                    fontSize: 14,
                    color: "rgba(44, 36, 29, 0.55)",
                  }}
                >
                  {state.isPage4 ? "p.4 / 128" : "p.5 / 128"}
                </div>
              </div>
            )}
          </BrowserFrame>
        </>
      )}
    </AbsoluteFill>
  );
}
