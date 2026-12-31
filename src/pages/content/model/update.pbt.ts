import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { getVisibleClips, type ClipItem, type CopySepId } from "../../../entities/clip";
import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import {
  asClipId,
  asJobId,
  just,
  nothing,
  type ClipId,
  type Maybe,
  type Rect,
} from "../../../shared/model";
import type { ContentMsg } from "./msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";

const arbClipId: fc.Arbitrary<ClipId> = fc
  .constantFrom("clip-1", "clip-2", "clip-3")
  .map((id) => asClipId(id));

const arbJobId = fc.constantFrom("job-1", "job-2", "job-3").map(asJobId);

const arbDir: fc.Arbitrary<DirMode> = fc.constantFrom("auto", "v", "h");

const arbCopySep: fc.Arbitrary<CopySepId> = fc.constantFrom("blank", "newline", "none");

const arbCoord = fc.integer({ min: 0, max: 1200 });

const arbRect: fc.Arbitrary<Rect> = fc.record({
  x: arbCoord,
  y: arbCoord,
  width: fc.integer({ min: 10, max: 600 }),
  height: fc.integer({ min: 10, max: 600 }),
});

const arbClipItem: fc.Arbitrary<ClipItem> = fc.record({
  id: arbClipId,
  text: fc.constantFrom("あいう", "テスト", "OCR結果"),
  createdAt: fc.integer({ min: 1, max: 1_000_000 }),
  thumb: fc.constant(nothing()),
});

const arbOcrResponse: fc.Arbitrary<Maybe<OcrResultResponse>> = fc.oneof(
  fc.constant(nothing<OcrResultResponse>()),
  fc.constant(just<OcrResultResponse>({ kind: "cancelled" })),
  fc.constant(just<OcrResultResponse>({ kind: "error", error: "err" })),
  fc
    .record({
      text: fc.constantFrom("", "  ", "抽出テキスト"),
      copied: fc.boolean(),
    })
    .map(({ text, copied }) =>
      just<OcrResultResponse>({ kind: "ok", text, copied, thumb: nothing() }),
    ),
);

const arbPanelMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constant<ContentMsg>({ kind: "ToggleOverlay" }),
  fc.constant<ContentMsg>({ kind: "OpenOverlay" }),
  fc.constant<ContentMsg>({ kind: "CloseOverlay" }),
  fc.constant<ContentMsg>({ kind: "ToggleClipboard" }),
  fc.constant<ContentMsg>({ kind: "OpenClipboard" }),
  fc.constant<ContentMsg>({ kind: "CloseClipboard" }),
  arbDir.map((dir): ContentMsg => ({ kind: "ChangeDir", dir })),
  arbCopySep.map((copySepId): ContentMsg => ({
    kind: "Clipboard",
    msg: { kind: "ChangeCopySep", copySepId },
  })),
  fc
    .array(arbClipItem, { maxLength: 3 })
    .map((items): ContentMsg => ({ kind: "ClipsChanged", items })),
  fc.constant<ContentMsg>({ kind: "Clipboard", msg: { kind: "ClearAll" } }),
);

const arbOverlayMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constant<ContentMsg>({ kind: "OverlayTogglePanel" }),
  fc
    .record({ x: arbCoord, y: arbCoord })
    .map(({ x, y }): ContentMsg => ({ kind: "Overlay", msg: { kind: "PointerDown", x, y } })),
  fc
    .record({ x: arbCoord, y: arbCoord })
    .map(({ x, y }): ContentMsg => ({ kind: "Overlay", msg: { kind: "PointerMove", x, y } })),
  fc
    .record({ x: arbCoord, y: arbCoord })
    .map((p): ContentMsg => ({ kind: "Overlay", msg: { kind: "PointerUp", ...p } })),
  fc
    .record({ width: fc.integer({ min: 0, max: 4000 }), height: fc.integer({ min: 0, max: 4000 }) })
    .map((p): ContentMsg => ({ kind: "ViewportResized", ...p })),
  fc.constant<ContentMsg>({ kind: "Overlay", msg: { kind: "PointerCancel" } }),
  fc.constant<ContentMsg>({ kind: "Overlay", msg: { kind: "HideGuide" } }),
);

const arbClipboardMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc
    .constantFrom("", "猫", "テスト 2026")
    .map((query): ContentMsg => ({ kind: "Clipboard", msg: { kind: "ChangeSearch", query } })),
  fc.constant<ContentMsg>({ kind: "ClipboardClearSearch" }),
  fc.constant<ContentMsg>({ kind: "ClipboardFocusSearch" }),
  fc.constant<ContentMsg>({ kind: "ClipboardBlurSearch" }),
  fc.constant<ContentMsg>({ kind: "ClipboardConfirmSearch" }),
  arbClipId.map((id): ContentMsg => ({ kind: "Clipboard", msg: { kind: "FocusItem", id } })),
  fc
    .constantFrom<-1 | 1>(-1, 1)
    .map((delta): ContentMsg => ({ kind: "ClipboardMoveFocus", delta })),
  fc
    .constantFrom<"copy" | "preview" | "select">("copy", "preview", "select")
    .map((mode): ContentMsg => ({ kind: "ClipboardActivateFocused", mode })),
  arbClipId.map((id): ContentMsg => ({ kind: "Clipboard", msg: { kind: "ToggleSelect", id } })),
  fc.constant<ContentMsg>({ kind: "Clipboard", msg: { kind: "ClearSelection" } }),
  arbClipId.map((id): ContentMsg => ({ kind: "Clipboard", msg: { kind: "TogglePreview", id } })),
  fc.constant<ContentMsg>({ kind: "ClipboardClosePreview" }),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipboardCopiedOne", id })),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipboardClearCopiedOne", id })),
  fc.constant<ContentMsg>({ kind: "ClipboardBatchCopy" }),
  fc.integer({ min: 1, max: 100 }).map((charCount): ContentMsg => ({
    kind: "ClipboardBatchCopied",
    charCount,
  })),
  fc.constant<ContentMsg>({ kind: "ClipboardClearBatchCopied" }),
  fc.constant<ContentMsg>({
    kind: "Clipboard",
    msg: { kind: "Zoom", src: "data:image/png;base64,AA==" },
  }),
  fc.constant<ContentMsg>({ kind: "ClipboardCloseZoom" }),
  arbClipId.map((id): ContentMsg => ({ kind: "Clipboard", msg: { kind: "DeleteItem", id } })),
  arbClipId.map((id): ContentMsg => ({ kind: "DeleteClipCommitted", id })),
);

const arbOcrToastMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc
    .record({ jobId: arbJobId, rect: arbRect, overlapsToast: fc.boolean() })
    .map((p): ContentMsg => ({ kind: "CleanPaintReady", ...p })),
  arbJobId.map((jobId): ContentMsg => ({ kind: "OcrCaptured", jobId })),
  fc
    .record({
      jobId: arbJobId,
      status: fc.constantFrom("", "認識中..."),
      progress: fc.double({ min: -1, max: 2, noNaN: true }),
    })
    .map((p): ContentMsg => ({ kind: "OcrProgress", ...p })),
  fc
    .record({ jobId: arbJobId, response: arbOcrResponse })
    .map((p): ContentMsg => ({ kind: "OcrResponseReceived", ...p })),
  fc
    .record({ jobId: arbJobId, message: fc.constant("failed") })
    .map((p): ContentMsg => ({ kind: "OcrRequestFailed", ...p })),
  arbJobId.map((jobId): ContentMsg => ({ kind: "Clipboard", msg: { kind: "CancelJob", jobId } })),
  fc.constant<ContentMsg>({ kind: "CancelLatestActiveJob" }),
  arbJobId.map((id): ContentMsg => ({ kind: "ToastFadeStarted", id })),
  arbJobId.map((id): ContentMsg => ({ kind: "ToastRemoved", id })),
  arbJobId.map((id): ContentMsg => ({ kind: "Toast", msg: { kind: "ClickOk", id } })),
);

type SameStep = readonly [fromView: ContentMsg, other: ContentMsg];

const arbSameStep: fc.Arbitrary<SameStep> = fc.oneof(
  arbDir.map((dir): SameStep => [
    { kind: "Overlay", msg: { kind: "ChangeDir", dir } },
    { kind: "ChangeDir", dir },
  ]),
  arbJobId.map((jobId): SameStep => [
    { kind: "Toast", msg: { kind: "Cancel", id: jobId } },
    { kind: "Clipboard", msg: { kind: "CancelJob", jobId } },
  ]),
  fc.constantFrom<SameStep>(
    [{ kind: "Overlay", msg: { kind: "TogglePanel" } }, { kind: "OverlayTogglePanel" }],
    [{ kind: "Overlay", msg: { kind: "OpenClipboard" } }, { kind: "OpenClipboard" }],
    [{ kind: "Overlay", msg: { kind: "Close" } }, { kind: "CloseOverlay" }],
    [{ kind: "Clipboard", msg: { kind: "StartOcr" } }, { kind: "OpenOverlay" }],
    [{ kind: "Clipboard", msg: { kind: "Close" } }, { kind: "CloseClipboard" }],
    [{ kind: "Clipboard", msg: { kind: "ClearSearch" } }, { kind: "ClipboardClearSearch" }],
    [{ kind: "Clipboard", msg: { kind: "ClosePreview" } }, { kind: "ClipboardClosePreview" }],
    [{ kind: "Clipboard", msg: { kind: "BatchCopy" } }, { kind: "ClipboardBatchCopy" }],
    [{ kind: "Clipboard", msg: { kind: "CloseZoom" } }, { kind: "ClipboardCloseZoom" }],
  ),
);

const arbContentMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  arbPanelMsg,
  arbOverlayMsg,
  arbClipboardMsg,
  arbOcrToastMsg,
  arbSameStep.map(([fromView]) => fromView),
);

function assertOverlayInvariants(model: ContentModel): void {
  if (model.panel.kind === "overlay" && model.panel.drag.kind === "dragging") {
    expect(model.panel.drag.rect.width).toBeGreaterThanOrEqual(0);
    expect(model.panel.drag.rect.height).toBeGreaterThanOrEqual(0);
  }
}

function assertClipboardAndToastInvariants(model: ContentModel): void {
  if (model.panel.kind === "clipboard") {
    expect(new Set(model.panel.selectedIds).size).toBe(model.panel.selectedIds.length);
    expect(new Set(model.panel.removingIds).size).toBe(model.panel.removingIds.length);
  }
  expect(new Set(model.toasts.map((t) => t.id)).size).toBe(model.toasts.length);
}

const FOCUS_RECONCILING_MSGS = new Set<string>([
  "ClipboardMoveFocus",
  "ClipboardConfirmSearch",
  "ClipboardClearSearch",
  "DeleteClipCommitted",
  "ChangeSearch",
  "ClearSearch",
]);

function assertPostStepInvariants(msg: ContentMsg, nextModel: ContentModel): void {
  if (msg.kind === "OcrResponseReceived" || msg.kind === "OcrRequestFailed") {
    expect(nextModel.activeJobs[msg.jobId]).toBeUndefined();
    expect(nextModel.toastHiddenForCapture).toBe(false);
  }
  if (
    FOCUS_RECONCILING_MSGS.has(msg.kind === "Clipboard" ? msg.msg.kind : msg.kind) &&
    nextModel.panel.kind === "clipboard" &&
    nextModel.panel.focusedId.kind === "just"
  ) {
    const visible = getVisibleClips(nextModel.clips, nextModel.panel.searchQuery);
    const focused = nextModel.panel.focusedId.value;
    expect(visible.some((item) => item.id === focused)).toBe(true);
  }
}

describe("Content update: invariants that hold after any sequence of messages", () => {
  it("preserves all panel, overlay, clipboard, toast, and job invariants across arbitrary message sequences", async () => {
    await fc.assert(
      fc.property(fc.array(arbContentMsg, { minLength: 1, maxLength: 60 }), (msgs) => {
        msgs.reduce<ContentModel>((model, msg) => {
          const [nextModel] = updateContent(model, msg);
          assertOverlayInvariants(nextModel);
          assertClipboardAndToastInvariants(nextModel);
          assertPostStepInvariants(msg, nextModel);
          return nextModel;
        }, INITIAL_CONTENT_MODEL);
      }),
      { numRuns: 150 },
    );
  });

  it("steps the same way for a view's message and the message that means the same from elsewhere", async () => {
    await fc.assert(
      fc.property(
        fc.array(arbContentMsg, { maxLength: 40 }),
        arbSameStep,
        (msgs, [fromView, other]) => {
          const model = msgs.reduce<ContentModel>(
            (acc, msg) => updateContent(acc, msg)[0],
            INITIAL_CONTENT_MODEL,
          );
          expect(updateContent(model, fromView)).toEqual(updateContent(model, other));
        },
      ),
      { numRuns: 150 },
    );
  });
});
