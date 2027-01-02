import { receivedMsg, backgroundToContent } from "../../../entities/messaging";
import * as fc from "fast-check";
import { assert, expect, it } from "vitest";
import { asClipId, asJobId, nothing } from "../../../shared/model";
import type { ContentMsg, KeyMsg } from "./msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";
import { updateFromKey } from "./fromKey";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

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

const arbKeyMsg: fc.Arbitrary<KeyMsg> = fc.oneof(
  fc.constantFrom<KeyMsg>(
    { kind: "BlurClipSearch" },
    { kind: "FocusClipSearch" },
    { kind: "ConfirmClipSearch" },
    { kind: "CancelLatestActiveJob" },
  ),
  fc.constantFrom<-1 | 1>(-1, 1).map((delta): KeyMsg => ({ kind: "MoveClipCursor", delta })),
  fc
    .constantFrom<"copy" | "preview" | "select">("copy", "preview", "select")
    .map((mode): KeyMsg => ({ kind: "ActivateClipAtCursor", mode })),
);

it("steps for a key's message as the page does for the same message under the key's name", async () => {
  await fc.assert(
    fc.property(arbModel, arbKeyMsg, (model, msg) => {
      expect(updateContent(model, { kind: "Key", msg })).toEqual(updateFromKey(model, msg));
    }),
    { numRuns: 200 },
  );
});

it("opens and closes no panel for a key's message of its own", async () => {
  await fc.assert(
    fc.property(arbModel, arbKeyMsg, (model, msg) => {
      expect(updateFromKey(model, msg)[0].panel.kind).toBe(model.panel.kind);
    }),
    { numRuns: 200 },
  );
});
