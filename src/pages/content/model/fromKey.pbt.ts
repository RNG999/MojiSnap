import { receivedMsg, backgroundToContent } from "../../../entities/messaging";
import * as fc from "fast-check";
import { expect, it } from "vitest";
import { asClipId, asJobId, nothing } from "../../../shared/model";
import type { ContentMsg } from "./msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";
import { updateFromKey } from "./fromKey";
import { updateFromClipboard, updateFromOverlay } from "./fromViews";

const arbDir = fc.constantFrom<"auto" | "v" | "h">("auto", "v", "h");
const arbJobId = fc.constantFrom("job-1", "job-2").map(asJobId);
const clips = ["clip-1", "clip-2"].map((id) => ({
  id: asClipId(id),
  text: "テスト",
  createdAt: 1,
  thumb: nothing(),
}));

const arbEarlier: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constantFrom<ContentMsg>(
    { kind: "Background", msg: receivedMsg(backgroundToContent, { kind: "ocr:toggle" }, "r1") },
    {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "r1"),
    },
    { kind: "ClipsChanged", items: clips },
    { kind: "Overlay", msg: { kind: "TogglePanel" } },
    { kind: "Clipboard", msg: { kind: "ChangeSearch", query: "テ" } },
    { kind: "Clipboard", msg: { kind: "ToggleSelect", id: asClipId("clip-1") } },
    { kind: "Clipboard", msg: { kind: "TogglePreview", id: asClipId("clip-2") } },
    { kind: "Clipboard", msg: { kind: "Zoom", src: "data:image/png;base64,AA==" } },
    { kind: "Key", msg: { kind: "ClipboardMoveFocus", delta: 1 } },
  ),
  arbJobId.map((jobId): ContentMsg => ({
    kind: "CleanPaintReady",
    jobId,
    rect: { x: 0, y: 0, width: 10, height: 10 },
    overlapsToast: false,
  })),
);

const arbModel: fc.Arbitrary<ContentModel> = fc
  .array(arbEarlier, { maxLength: 12 })
  .map((msgs) =>
    msgs.reduce<ContentModel>((model, msg) => updateContent(model, msg)[0], INITIAL_CONTENT_MODEL),
  );

type Step = ReturnType<typeof updateFromKey>;
type SameStep = readonly [
  byKey: (model: ContentModel) => Step,
  byView: (model: ContentModel) => Step,
];

const arbSameStep: fc.Arbitrary<SameStep> = fc.oneof(
  arbDir.map((dir): SameStep => [
    (model) => updateFromKey(model, { kind: "ChangeDir", dir }),
    (model) => updateFromOverlay(model, { kind: "ChangeDir", dir }),
  ]),
  fc.constantFrom<SameStep>(
    [
      (model) => updateFromKey(model, { kind: "OverlayTogglePanel" }),
      (model) => updateFromOverlay(model, { kind: "TogglePanel" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "OpenClipboard" }),
      (model) => updateFromOverlay(model, { kind: "OpenClipboard" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "CloseOverlay" }),
      (model) => updateFromOverlay(model, { kind: "Close" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "CloseOverlay" }),
      (model) => {
        const [next, cmds] = updateContent(model, {
          kind: "Background",
          msg: receivedMsg(backgroundToContent, { kind: "ocr:close" }, "r1"),
        });
        return [next, cmds.filter((cmd) => cmd.kind !== "Reply")];
      },
    ],
    [
      (model) => updateFromKey(model, { kind: "OpenOverlay" }),
      (model) => updateFromClipboard(model, { kind: "StartOcr" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "CloseClipboard" }),
      (model) => updateFromClipboard(model, { kind: "Close" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "ClipboardClearSearch" }),
      (model) => updateFromClipboard(model, { kind: "ClearSearch" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "ClipboardClosePreview" }),
      (model) => updateFromClipboard(model, { kind: "ClosePreview" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "ClipboardBatchCopy" }),
      (model) => updateFromClipboard(model, { kind: "BatchCopy" }),
    ],
    [
      (model) => updateFromKey(model, { kind: "ClipboardCloseZoom" }),
      (model) => updateFromClipboard(model, { kind: "CloseZoom" }),
    ],
  ),
);

it("steps the same way for a key and for the view's message that means the same", async () => {
  await fc.assert(
    fc.property(arbModel, arbSameStep, (model, [byKey, byView]) => {
      expect(byKey(model)).toEqual(byView(model));
    }),
    { numRuns: 200 },
  );
});
