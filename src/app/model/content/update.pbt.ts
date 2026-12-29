import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ClipItem, CopySepId } from "../../../entities/clip";
import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import { asClipId, just, nothing, type ClipId, type Maybe, type Rect } from "../../../shared/model";
import type { ContentMsg } from "./msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";

const arbClipId: fc.Arbitrary<ClipId> = fc
  .constantFrom("clip-1", "clip-2", "clip-3")
  .map((id) => asClipId(id));

const arbJobId = fc.constantFrom("job-1", "job-2", "job-3");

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
  thumb: fc.constant(""),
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
    .map(({ text, copied }) => just<OcrResultResponse>({ kind: "ok", text, copied, thumb: "" })),
);

const arbPanelMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constant<ContentMsg>({ kind: "ToggleOverlay" }),
  fc.constant<ContentMsg>({ kind: "OpenOverlay" }),
  fc.constant<ContentMsg>({ kind: "CloseOverlay" }),
  fc.constant<ContentMsg>({ kind: "ToggleClipboard" }),
  fc.constant<ContentMsg>({ kind: "OpenClipboard" }),
  fc.constant<ContentMsg>({ kind: "CloseClipboard" }),
  arbDir.map((dir): ContentMsg => ({ kind: "ChangeDir", dir })),
  arbCopySep.map((copySepId): ContentMsg => ({ kind: "ChangeCopySep", copySepId })),
  fc
    .array(arbClipItem, { maxLength: 3 })
    .map((items): ContentMsg => ({ kind: "ClipsChanged", items })),
  fc.constant<ContentMsg>({ kind: "ClearClips" }),
);

const arbOverlayMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constant<ContentMsg>({ kind: "OverlayTogglePanel" }),
  fc.record({ x: arbCoord, y: arbCoord }).map(({ x, y }): ContentMsg => ({
    kind: "OverlayPointerDown",
    x,
    y,
  })),
  fc.record({ x: arbCoord, y: arbCoord }).map(({ x, y }): ContentMsg => ({
    kind: "OverlayPointerMove",
    x,
    y,
  })),
  fc
    .record({
      x: arbCoord,
      y: arbCoord,
      viewportWidth: fc.constant(1280),
      viewportHeight: fc.constant(800),
    })
    .map((p): ContentMsg => ({ kind: "OverlayPointerUp", ...p })),
  fc.constant<ContentMsg>({ kind: "OverlayPointerCancel" }),
  fc.constant<ContentMsg>({ kind: "OverlayHideGuide" }),
);

const arbClipboardMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  arbClipId.map((id): ContentMsg => ({ kind: "ClipboardToggleSelect", id })),
  fc.constant<ContentMsg>({ kind: "ClipboardClearSelection" }),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipboardTogglePreview", id })),
  fc.constant<ContentMsg>({ kind: "ClipboardClosePreview" }),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipboardCopiedOne", id })),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipboardClearCopiedOne", id })),
  fc.constant<ContentMsg>({ kind: "ClipboardBatchCopy" }),
  fc.integer({ min: 1, max: 100 }).map((charCount): ContentMsg => ({
    kind: "ClipboardBatchCopied",
    charCount,
  })),
  fc.constant<ContentMsg>({ kind: "ClipboardClearBatchCopied" }),
  fc.constant<ContentMsg>({ kind: "ClipboardZoom", src: "data:image/png;base64,AA==" }),
  fc.constant<ContentMsg>({ kind: "ClipboardCloseZoom" }),
  arbClipId.map((id): ContentMsg => ({ kind: "DeleteClip", id })),
  arbClipId.map((id): ContentMsg => ({ kind: "DeleteClipCommitted", id })),
);

const arbOcrToastMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc
    .record({ rect: arbRect, overlapsToast: fc.boolean() })
    .map((p): ContentMsg => ({ kind: "SelectRect", ...p })),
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
  arbJobId.map((jobId): ContentMsg => ({ kind: "CancelJob", jobId })),
  fc.constant<ContentMsg>({ kind: "CancelLatestActiveJob" }),
  arbJobId.map((id): ContentMsg => ({ kind: "ToastFadeStarted", id })),
  arbJobId.map((id): ContentMsg => ({ kind: "ToastRemoved", id })),
  arbJobId.map((id): ContentMsg => ({ kind: "ClickOkToast", id })),
);

const arbContentMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  arbPanelMsg,
  arbOverlayMsg,
  arbClipboardMsg,
  arbOcrToastMsg,
);

function assertOverlayInvariants(model: ContentModel): void {
  if (model.panel !== "overlay") {
    expect(model.overlay.dragging).toBe(false);
    expect(model.overlay.panelOpen).toBe(false);
    expect(model.overlay.rect.kind).toBe("nothing");
  }
  if (model.overlay.dragging) {
    expect(model.overlay.rect.kind).toBe("just");
  } else {
    expect(model.overlay.rect.kind).toBe("nothing");
  }
  if (model.overlay.rect.kind === "just") {
    expect(model.overlay.rect.value.width).toBeGreaterThanOrEqual(0);
    expect(model.overlay.rect.value.height).toBeGreaterThanOrEqual(0);
  }
}

function assertClipboardAndToastInvariants(model: ContentModel): void {
  if (model.panel !== "clipboard") {
    expect(model.clipboard.selectedIds).toHaveLength(0);
    expect(model.clipboard.removingIds).toHaveLength(0);
    expect(model.clipboard.previewId.kind).toBe("nothing");
    expect(model.clipboard.zoomedImg.kind).toBe("nothing");
  }
  expect(new Set(model.clipboard.selectedIds).size).toBe(model.clipboard.selectedIds.length);
  expect(new Set(model.clipboard.removingIds).size).toBe(model.clipboard.removingIds.length);
  expect(new Set(model.toasts.map((t) => t.id)).size).toBe(model.toasts.length);
}

function assertPostStepInvariants(msg: ContentMsg, nextModel: ContentModel): void {
  if (msg.kind === "OcrResponseReceived" || msg.kind === "OcrRequestFailed") {
    expect(nextModel.activeJobs[msg.jobId]).toBeUndefined();
    expect(nextModel.toastHiddenForCapture).toBe(false);
  }
}

describe("Content TEA state-machine invariants (subcoalgebra PBT)", () => {
  it("preserves all panel, overlay, clipboard, toast, and job invariants across arbitrary message sequences", () => {
    fc.assert(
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
});
