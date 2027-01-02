import { receivedMsg, backgroundToContent } from "../../../entities/messaging";
import * as fc from "fast-check";
import { assert, expect, it } from "vitest";
import { asClipId, asJobId, nothing } from "../../../shared/model";
import type { ContentMsg } from "./msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";
import { updateFromClipPanel, updateFromOverlay, updateFromToast } from "./fromViews";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

const arbWritingMode = fc.constantFrom<"auto" | "v" | "h">("auto", "v", "h");
const arbJobId = fc.constantFrom(asJobId("job-1"), asJobId("job-2"));
const clips = [asClipId("clip-1"), asClipId("clip-2")].map((id) => ({
  id,
  text: "テスト",
  createdAt: 1,
  extractedText: nothing(),
  thumb: nothing(),
}));

const arbEarlier: fc.Arbitrary<ContentMsg> = fc.oneof(
  fc.constantFrom<ContentMsg>(
    {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "overlay:toggle" }, "r1", OWN),
    },
    {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "clips:toggle" }, "r1", OWN),
    },
    { kind: "ClipsChanged", items: clips },
    { kind: "Overlay", msg: { kind: "TogglePanel" } },
    { kind: "ClipPanel", msg: { kind: "ChangeSearch", query: "テ" } },
    { kind: "ClipPanel", msg: { kind: "ToggleSelect", id: asClipId("clip-1") } },
    { kind: "ClipPanel", msg: { kind: "TogglePreview", id: asClipId("clip-2") } },
    { kind: "ClipPanel", msg: { kind: "Zoom", src: "data:image/png;base64,AA==" } },
    { kind: "Key", msg: { kind: "MoveClipCursor", delta: 1 } },
  ),
  arbJobId.map((jobId): ContentMsg => ({
    kind: "RepaintedWithoutExtensionUi",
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

it("cancels a job the same way from a toast and from the clip panel", async () => {
  await fc.assert(
    fc.property(arbModel, arbJobId, (model, jobId) => {
      expect(updateFromToast(model, { kind: "CancelJob", id: jobId })).toEqual(
        updateFromClipPanel(model, { kind: "CancelJob", jobId }),
      );
    }),
    { numRuns: 200 },
  );
});

it("closes the overlay the same way from its view and for background's overlay:close", async () => {
  await fc.assert(
    fc.property(arbModel, (model) => {
      const [next, cmds] = updateContent(model, {
        kind: "Background",
        msg: receivedMsg(backgroundToContent, { kind: "overlay:close" }, "r1", OWN),
      });
      expect(updateFromOverlay(model, { kind: "Close" })).toEqual([
        next,
        cmds.filter((cmd) => cmd.kind !== "Reply"),
      ]);
    }),
    { numRuns: 200 },
  );
});

it("steps for a view's message as the page does for the same message under the view's name", async () => {
  await fc.assert(
    fc.property(arbModel, arbWritingMode, (model, writingMode) => {
      expect(
        updateContent(model, {
          kind: "Overlay",
          msg: { kind: "ChangeWritingMode", writingMode },
        })[0],
      ).toEqual(updateFromOverlay(model, { kind: "ChangeWritingMode", writingMode })[0]);
    }),
    { numRuns: 100 },
  );
});
