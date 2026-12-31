import * as fc from "fast-check";
import { expect, it } from "vitest";
import { updateFromBackground } from "./fromBackground";
import type { ContentMsg } from "./msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";

const arbEarlier = fc.constantFrom<ContentMsg>(
  { kind: "Background", msg: { kind: "ocr:toggle" } },
  { kind: "Background", msg: { kind: "clipboard:toggle" } },
  { kind: "Background", msg: { kind: "ocr:close" } },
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
      const [toggledOverlay] = updateFromBackground(model, { kind: "ocr:toggle" });
      expect(toggledOverlay.panel.kind === "overlay").toBe(model.panel.kind !== "overlay");

      const [toggledClipboard] = updateFromBackground(model, { kind: "clipboard:toggle" });
      expect(toggledClipboard.panel.kind === "clipboard").toBe(model.panel.kind !== "clipboard");

      const [closed] = updateFromBackground(model, { kind: "ocr:close" });
      expect(closed.panel.kind).not.toBe("overlay");
      expect(closed.panel.kind === "clipboard").toBe(model.panel.kind === "clipboard");
    }),
    { numRuns: 200 },
  );
});
