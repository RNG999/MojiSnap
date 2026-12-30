import { useCurrentFrame, useVideoConfig } from "remotion";
import { PAGE42_RECT, PAGE43_RECT, computeTimeline } from "../../../features/timeline";
import {
  JOINED_SAMPLE_CHARS,
  SAMPLE_BOOK_TITLE,
  SAMPLE_CLIPS,
  SAMPLE_PARAGRAPHS,
  STYLE_TOKENS,
} from "../../../shared/config";
import { fromUndefined, just, NOOP, nothing } from "../../../shared/lib";
import {
  BrowserFrame,
  ClipboardPanel,
  Cursor,
  SelectionOverlay,
  StudioCanvas,
  ToastStack,
} from "../../../shared/ui";
import { NoteScene } from "./Note";
import { OutroScene } from "./Outro";

const FIRST_TEXT = SAMPLE_PARAGRAPHS[1];
const SECOND_TEXT = SAMPLE_PARAGRAPHS[2];

export function PromoVideo() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const state = computeTimeline(
    frame,
    fps,
    FIRST_TEXT.length,
    SECOND_TEXT.length,
    JOINED_SAMPLE_CHARS,
  );

  const demoSelectedIds =
    state.selectedClipCount === 2
      ? [SAMPLE_CLIPS[1].id, SAMPLE_CLIPS[2].id]
      : state.selectedClipCount === 1
        ? [SAMPLE_CLIPS[1].id]
        : [];

  const overlayNode = state.overlayRect ? (
    <>
      <SelectionOverlay
        dir="auto"
        clipCount={state.overlayClipCount}
        rect={just(state.overlayRect)}
        onChangeDir={NOOP}
        onOpenClipboard={NOOP}
        onTogglePanel={NOOP}
        onPointerDown={NOOP}
        onPointerMove={NOOP}
        onPointerUp={NOOP}
        onPointerCancel={NOOP}
        onHideGuide={NOOP}
        onClose={NOOP}
      />
      {state.cursor && (
        <Cursor
          x={state.cursor.x}
          y={state.cursor.y}
          kind={state.cursor.kind}
          clicking={state.cursor.clicking}
          opacity={state.cursor.opacity}
        />
      )}
    </>
  ) : state.toasts.length > 0 ? (
    <ToastStack items={state.toasts} hidden={false} onCancel={NOOP} onClickOk={NOOP} />
  ) : state.showClipboard ? (
    <>
      <ClipboardPanel
        items={SAMPLE_CLIPS.slice(1, 3)}
        runningJobs={[]}
        copySepId="blank"
        visible
        selectedIds={demoSelectedIds}
        previewId={state.showPreview ? just(SAMPLE_CLIPS[2].id) : nothing()}
        batchCopiedChars={fromUndefined(state.batchCopiedChars ?? undefined)}
        onChangeCopySep={NOOP}
        onCancelJob={NOOP}
        onDeleteItem={NOOP}
        onClearAll={NOOP}
        onStartOcr={NOOP}
        onChangeSearch={NOOP}
        onClearSearch={NOOP}
        onToggleSelect={NOOP}
        onClearSelection={NOOP}
        onFocusItem={NOOP}
        onTogglePreview={NOOP}
        onClosePreview={NOOP}
        onCopyOne={NOOP}
        onBatchCopy={NOOP}
        onZoom={NOOP}
        onCloseZoom={NOOP}
        onClose={NOOP}
      />
      {state.cursor && (
        <Cursor
          x={state.cursor.x}
          y={state.cursor.y}
          kind={state.cursor.kind}
          clicking={state.cursor.clicking}
          opacity={state.cursor.opacity}
        />
      )}
    </>
  ) : null;

  const activeRect = state.isPage42 ? PAGE42_RECT : PAGE43_RECT;

  return (
    <StudioCanvas
      tone="warm"
      style={{
        padding: "44px 72px 52px",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      {state.showOutro ? (
        <OutroScene opacity={state.outroOpacity} />
      ) : (
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              zIndex: 2,
            }}
          >
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "0.01em" }}>MojiSnap</div>
            <div
              style={{
                fontFamily: STYLE_TOKENS.fontSerif,
                fontSize: 22,
                fontWeight: 600,
                color: STYLE_TOKENS.ink,
              }}
            >
              {state.caption}
            </div>
          </div>

          <div
            style={{
              flex: 1,
              borderRadius: 14,
              overflow: "hidden",
              display: "flex",
              zIndex: 2,
            }}
          >
            <div
              style={{
                flex: 1,
                transform: `scale(${state.cameraScale})`,
                transformOrigin: state.cameraOrigin,
                display: "flex",
              }}
            >
              <BrowserFrame style={{ flex: 1 }} overlay={overlayNode}>
                {state.showNote ? (
                  <NoteScene
                    firstText={FIRST_TEXT}
                    secondText={SECOND_TEXT}
                    pasted={state.pasted}
                    pasteFlash={state.pasteFlash}
                    caretVisible={state.caretVisible}
                  />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      background: STYLE_TOKENS.paperWarm,
                      color: "#292524",
                      position: "relative",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: 26,
                        right: 44,
                        fontFamily: STYLE_TOKENS.fontSerif,
                        fontSize: 13,
                        letterSpacing: "0.14em",
                        color: "rgba(41, 37, 36, 0.42)",
                      }}
                    >
                      {SAMPLE_BOOK_TITLE}
                    </div>

                    <div
                      style={{
                        position: "absolute",
                        left: activeRect.x + 20,
                        top: activeRect.y + 18,
                        width: activeRect.width - 40,
                        height: activeRect.height - 36,
                        writingMode: "vertical-rl",
                        fontFamily: STYLE_TOKENS.fontSerif,
                        fontSize: 30,
                        lineHeight: 2.2,
                        letterSpacing: "0.06em",
                        display: "flex",
                        justifyContent: "flex-start",
                        opacity: state.isPage42 ? 1 : state.pageTurnProgress,
                        transform: state.isPage42
                          ? "none"
                          : `translateX(${(1 - state.pageTurnProgress) * -28}px)`,
                      }}
                    >
                      <p style={{ margin: 0 }}>　{state.isPage42 ? FIRST_TEXT : SECOND_TEXT}</p>
                    </div>

                    <div
                      style={{
                        position: "absolute",
                        left: 44,
                        right: 44,
                        bottom: 26,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        opacity: 0.52,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: STYLE_TOKENS.fontSerif,
                          fontSize: 14,
                          letterSpacing: "0.08em",
                        }}
                      >
                        {state.isPage42 ? "42" : "43"}
                      </span>
                      <div
                        style={{
                          width: 180,
                          height: 2,
                          borderRadius: 999,
                          background: "rgba(41, 37, 36, 0.14)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: state.isPage42 ? "34%" : "36%",
                            height: "100%",
                            background: "rgba(41, 37, 36, 0.48)",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </BrowserFrame>
            </div>
          </div>
        </>
      )}
    </StudioCanvas>
  );
}
