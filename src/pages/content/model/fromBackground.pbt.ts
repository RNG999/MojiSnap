import {
  receivedMsg,
  backgroundToContent,
  type BackgroundToContentRequest,
} from "../../../entities/messaging";
import { asJobId } from "../../../shared/model";
import * as fc from "fast-check";
import { assert, expect, it } from "vitest";
import { updateFromBackground } from "./fromBackground";
import type { ContentMsg } from "./msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

const arbEarlier = fc.constantFrom<ContentMsg>(
  {
    kind: "Background",
    msg: receivedMsg(backgroundToContent, { kind: "overlay:toggle" }, "r1", OWN),
  },
  {
    kind: "Background",
    msg: receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "r1", OWN),
  },
  {
    kind: "Background",
    msg: receivedMsg(backgroundToContent, { kind: "overlay:close" }, "r1", OWN),
  },
  { kind: "Overlay", msg: { kind: "TogglePanel" } },
  { kind: "Overlay", msg: { kind: "OpenClipboard" } },
  { kind: "Clipboard", msg: { kind: "StartOcr" } },
  { kind: "Clipboard", msg: { kind: "ChangeSearch", query: "テ" } },
);

const arbModel: fc.Arbitrary<ContentModel> = fc
  .array(arbEarlier, { maxLength: 12 })
  .map((msgs) =>
    msgs.reduce<ContentModel>((model, msg) => updateContent(model, msg)[0], INITIAL_CONTENT_MODEL),
  );

it("flips whether a panel is open on its toggle, and leaves no overlay open on a close", async () => {
  await fc.assert(
    fc.property(arbModel, (model) => {
      const [toggledOverlay] = updateFromBackground(
        model,
        receivedMsg(backgroundToContent, { kind: "overlay:toggle" }, "r1", OWN),
      );
      expect(toggledOverlay.panel.kind === "overlay").toBe(model.panel.kind !== "overlay");

      const [toggledClipboard] = updateFromBackground(
        model,
        receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "r1", OWN),
      );
      expect(toggledClipboard.panel.kind === "clipboard").toBe(model.panel.kind !== "clipboard");

      const [closed] = updateFromBackground(
        model,
        receivedMsg(backgroundToContent, { kind: "overlay:close" }, "r1", OWN),
      );
      expect(closed.panel.kind).not.toBe("overlay");
      expect(closed.panel.kind === "clipboard").toBe(model.panel.kind === "clipboard");
    }),
    { numRuns: 200 },
  );
});

it("replies to what background sent exactly once, and a toggle with whether the overlay is then open", async () => {
  const jobId = asJobId("job-1");
  const arbSent = fc.constantFrom<BackgroundToContentRequest>(
    { kind: "overlay:toggle" },
    { kind: "overlay:close" },
    { kind: "clipboard:toggle" },
    { kind: "ocr:screenshotTaken", jobId },
    { kind: "ocr:progress", jobId, status: "認識中...", progress: 0.5 },
  );
  await fc.assert(
    fc.property(arbModel, arbSent, (model, sent) => {
      const msg = receivedMsg(backgroundToContent, sent, "probe", OWN);
      const [next, cmds] = updateFromBackground(model, msg);
      const replies = cmds.flatMap((cmd) => (cmd.kind === "Reply" ? [cmd] : []));

      expect(replies.map((reply) => reply.callNo)).toEqual([msg.callNo]);
      expect(replies.map((reply) => reply.response)).toEqual([
        msg.kind === "overlay:toggle"
          ? { ok: true, open: next.panel.kind === "overlay" }
          : { ok: true },
      ]);
    }),
    { numRuns: 200 },
  );
});
