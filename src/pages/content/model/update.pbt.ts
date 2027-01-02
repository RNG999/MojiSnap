import { receivedMsg, backgroundToContent } from "../../../entities/messaging";
import * as fc from "fast-check";
import { assert, describe, expect, it } from "vitest";
import { getVisibleClips, type ClipItem, type CopySepId } from "../../../entities/clip";
import type { WritingMode, OcrReply } from "../../../entities/ocr";
import {
  asClipId,
  asJobId,
  just,
  maybe,
  nothing,
  type ClipId,
  Maybe,
  type Rect,
} from "../../../shared/model";
import type { ContentMsg } from "./msg";
import { hasEditDraft, INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

const arbClipId: fc.Arbitrary<ClipId> = fc
  .constantFrom("clip-1", "clip-2", "clip-3")
  .map((id) => asClipId(id));

const arbJobId = fc.constantFrom("job-1", "job-2", "job-3").map(asJobId);

const arbWritingMode: fc.Arbitrary<WritingMode> = fc.constantFrom("auto", "v", "h");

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
  extractedText: fc.constant(nothing()),
});

const arbOcrReply: fc.Arbitrary<Maybe<OcrReply>> = fc.oneof(
  fc.constant(nothing<OcrReply>()),
  fc.constant(just<OcrReply>({ kind: "cancelled" })),
  fc.constant(just<OcrReply>({ kind: "error", error: "err" })),
  fc
    .record({
      text: fc.constantFrom("", "  ", "抽出テキスト"),
      copied: fc.boolean(),
    })
    .map(({ text, copied }) =>
      just<OcrReply>({ kind: "recognized", text, copied, thumb: nothing() }),
    ),
);

const arbPanelMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constant<ContentMsg>({
    kind: "Background",
    msg: receivedMsg(backgroundToContent, { kind: "overlay:toggle" }, "r1", OWN),
  }),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "StartOcr" } }),
  fc.constant<ContentMsg>({
    kind: "Background",
    msg: receivedMsg(backgroundToContent, { kind: "overlay:close" }, "r1", OWN),
  }),
  fc.constant<ContentMsg>({
    kind: "Background",
    msg: receivedMsg(backgroundToContent, { kind: "clips:toggle" }, "r1", OWN),
  }),
  fc.constant<ContentMsg>({ kind: "Overlay", msg: { kind: "OpenClipPanel" } }),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "Close" } }),
  arbWritingMode.map((writingMode): ContentMsg => ({
    kind: "Overlay",
    msg: { kind: "ChangeWritingMode", writingMode },
  })),
  arbCopySep.map((copySepId): ContentMsg => ({
    kind: "ClipPanel",
    msg: { kind: "ChangeCopySep", copySepId },
  })),
  fc
    .array(arbClipItem, { maxLength: 3 })
    .map((items): ContentMsg => ({ kind: "ClipsChanged", items })),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "ClearClips" } }),
);

const arbOverlayMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constant<ContentMsg>({ kind: "Overlay", msg: { kind: "TogglePanel" } }),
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

const arbClipPanelMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc
    .constantFrom("", "猫", "テスト 2026")
    .map((query): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "ChangeSearch", query } })),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "ClearSearch" } }),
  fc.constant<ContentMsg>({ kind: "Key", msg: { kind: "FocusClipSearch" } }),
  fc.constant<ContentMsg>({ kind: "Key", msg: { kind: "BlurClipSearch" } }),
  fc.constant<ContentMsg>({ kind: "Key", msg: { kind: "ConfirmClipSearch" } }),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "SetClipCursor", id } })),
  fc
    .constantFrom<-1 | 1>(-1, 1)
    .map((delta): ContentMsg => ({ kind: "Key", msg: { kind: "MoveClipCursor", delta } })),
  fc
    .constantFrom<"copy" | "preview" | "select">("copy", "preview", "select")
    .map((mode): ContentMsg => ({ kind: "Key", msg: { kind: "ActivateClipAtCursor", mode } })),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "ToggleSelect", id } })),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "ClearSelection" } }),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "TogglePreview", id } })),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "ClosePreview" } }),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipCopied", id })),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipCopiedMarkExpired", id })),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "CopySelectedClips" } }),
  fc.integer({ min: 1, max: 100 }).map((charCount): ContentMsg => ({
    kind: "SelectedClipsCopied",
    charCount,
  })),
  fc.constant<ContentMsg>({ kind: "SelectedClipsCopiedMarkExpired" }),
  fc.constant<ContentMsg>({
    kind: "ClipPanel",
    msg: { kind: "Zoom", src: "data:image/png;base64,AA==" },
  }),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "CloseZoom" } }),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "DeleteClip", id } })),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "StartEdit" } }),
  fc
    .constantFrom("", "直した")
    .map((text): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "ChangeEditDraft", text } })),
  fc
    .constantFrom("mine" as const, "latest" as const)
    .map((side): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "ShowDraftSide", side } })),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "SaveEdit" } }),
  fc.constant<ContentMsg>({ kind: "ClipPanel", msg: { kind: "CancelEdit" } }),
  arbClipId.map((id): ContentMsg => ({
    kind: "ClipPanel",
    msg: { kind: "RevertToExtracted", id },
  })),
  arbClipId.map((id): ContentMsg => ({ kind: "ClipRemovalAnimationFinished", id })),
);

const arbOcrToastMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc
    .record({ jobId: arbJobId, rect: arbRect, overlapsToast: fc.boolean() })
    .map((p): ContentMsg => ({ kind: "RepaintedWithoutExtensionUi", ...p })),
  arbJobId.map((jobId): ContentMsg => ({
    kind: "Background",
    msg: receivedMsg(backgroundToContent, { kind: "ocr:screenshotTaken", jobId }, "r1", OWN),
  })),
  fc
    .record({
      jobId: arbJobId,
      status: fc.constantFrom("", "認識中..."),
      progress: fc.double({ min: -1, max: 2, noNaN: true }),
    })
    .map((p): ContentMsg => ({
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "ocr:progress", ...p }, "r1", OWN),
    })),
  fc
    .record({ jobId: arbJobId, response: arbOcrReply })
    .map((p): ContentMsg => ({ kind: "OcrReplyReceived", ...p })),
  fc
    .record({ jobId: arbJobId, message: fc.constant("failed") })
    .map((p): ContentMsg => ({ kind: "OcrRequestFailed", ...p })),
  arbJobId.map((jobId): ContentMsg => ({ kind: "ClipPanel", msg: { kind: "CancelJob", jobId } })),
  fc.constant<ContentMsg>({ kind: "Key", msg: { kind: "CancelLatestActiveJob" } }),
  arbJobId.map((id): ContentMsg => ({ kind: "ToastFadeStarted", id })),
  arbJobId.map((id): ContentMsg => ({ kind: "ToastRemoved", id })),
  arbJobId.map((id): ContentMsg => ({ kind: "Toast", msg: { kind: "ClickOk", id } })),
);

const arbContentMsg: fc.Arbitrary<ContentMsg> = fc.oneof(
  arbPanelMsg,
  arbOverlayMsg,
  arbClipPanelMsg,
  arbOcrToastMsg,
);

function assertOverlayInvariants(model: ContentModel): void {
  if (model.panel.kind === "overlay" && model.panel.drag.kind === "dragging") {
    expect(model.panel.drag.rect.width).toBeGreaterThanOrEqual(0);
    expect(model.panel.drag.rect.height).toBeGreaterThanOrEqual(0);
  }
}

function assertClipPanelAndToastInvariants(model: ContentModel): void {
  if (model.panel.kind === "clips") {
    expect(new Set(model.panel.selectedIds).size).toBe(model.panel.selectedIds.length);
    expect(new Set(model.panel.removingIds).size).toBe(model.panel.removingIds.length);
    if (hasEditDraft(model.panel)) {
      const previewed = maybe(model.panel.preview, nothing(), ({ id }) => just(id));
      expect(model.clips.some((item) => Maybe.elem(previewed, item.id))).toBe(true);
    }
    expect(
      model.clips.every((item) => item.text.length > 0 || item.extractedText.kind === "nothing"),
    ).toBe(true);
  }
  expect(new Set(model.toasts.map((t) => t.id)).size).toBe(model.toasts.length);
}

const FOCUS_RECONCILING_MSGS = new Set<string>([
  "MoveClipCursor",
  "ConfirmClipSearch",
  "ClipRemovalAnimationFinished",
  "ChangeSearch",
  "ClearSearch",
]);

function assertPostStepInvariants(msg: ContentMsg, nextModel: ContentModel): void {
  if (msg.kind === "OcrReplyReceived" || msg.kind === "OcrRequestFailed") {
    expect(nextModel.activeJobs[msg.jobId]).toBeUndefined();
    expect(nextModel.toastHiddenForCapture).toBe(false);
  }
  if (
    FOCUS_RECONCILING_MSGS.has(
      msg.kind === "ClipPanel" || msg.kind === "Key" ? msg.msg.kind : msg.kind,
    ) &&
    nextModel.panel.kind === "clips" &&
    nextModel.panel.cursorId.kind === "just"
  ) {
    const visible = getVisibleClips(nextModel.clips, nextModel.panel.searchQuery);
    const atCursor = nextModel.panel.cursorId.value;
    expect(visible.some((item) => item.id === atCursor)).toBe(true);
  }
}

describe("Content update: invariants that hold after any sequence of messages", () => {
  it("preserves all panel, overlay, clip panel, toast, and job invariants across arbitrary message sequences", async () => {
    await fc.assert(
      fc.property(fc.array(arbContentMsg, { minLength: 1, maxLength: 60 }), (msgs) => {
        msgs.reduce<ContentModel>((model, msg) => {
          const [nextModel] = updateContent(model, msg);
          assertOverlayInvariants(nextModel);
          assertClipPanelAndToastInvariants(nextModel);
          assertPostStepInvariants(msg, nextModel);
          return nextModel;
        }, INITIAL_CONTENT_MODEL);
      }),
      { numRuns: 150 },
    );
  });
});
