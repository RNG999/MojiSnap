import { describe, expect, it } from "vitest";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";

describe("TEA updateContent", () => {
  it("opens overlay with ocr:warm command and closes cleanly", () => {
    const [openedModel, openedCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "ToggleOverlay",
    });
    expect(openedModel.panel.kind).toBe("overlay");
    expect(openedCmds).toEqual([{ kind: "SendRuntimeMessage", message: { type: "ocr:warm" } }]);

    const [closedModel, closedCmds] = updateContent(openedModel, { kind: "CloseOverlay" });
    expect(closedModel.panel.kind).toBe("closed");
    expect(closedCmds).toEqual([]);
  });

  it("toggles clipboard panel and persists dir changes", () => {
    const [clipModel] = updateContent(INITIAL_CONTENT_MODEL, { kind: "ToggleClipboard" });
    expect(clipModel.panel.kind).toBe("clipboard");

    const [dirModel, dirCmds] = updateContent(clipModel, { kind: "ChangeDir", dir: "v" });
    expect(dirModel.dir).toBe("v");
    expect(dirCmds[0]?.kind).toBe("WriteLocalStorage");
  });
});
