import { describe, expect, it } from "vitest";
import type { ClipItem } from "../../../entities/clip";
import { asClipId, just, nothing } from "../../../shared/model";
import {
  batchCopyClipboard,
  clearClipboardSelection,
  commitDeleteClip,
  startDeleteClip,
  toggleClipboardPreview,
  toggleClipboardSelect,
} from "./clipboard";
import { INITIAL_CLIPBOARD_PANEL, INITIAL_CONTENT_MODEL, type ContentModel } from "./state";

const c1 = asClipId("clip-1");
const c2 = asClipId("clip-2");

const items: readonly ClipItem[] = [
  { id: c1, text: "最初のテキスト", thumb: "", createdAt: 100 },
  { id: c2, text: "次のテキスト", thumb: "", createdAt: 200 },
];

const openClipboardModel: ContentModel = {
  ...INITIAL_CONTENT_MODEL,
  panel: INITIAL_CLIPBOARD_PANEL,
  clips: items,
};

describe("content clipboard transitions", () => {
  it("preserves selection order and joins batch copy with configured separator", () => {
    const [m1] = toggleClipboardSelect(openClipboardModel, c2);
    const [m2] = toggleClipboardSelect(m1, c1);
    const [, cmdsBlank] = batchCopyClipboard(m2);
    expect(cmdsBlank).toEqual([{ kind: "CopyBatchClips", text: "次のテキスト\n\n最初のテキスト" }]);

    const [, cmdsNewline] = batchCopyClipboard({ ...m2, copySepId: "newline" });
    expect(cmdsNewline).toEqual([{ kind: "CopyBatchClips", text: "次のテキスト\n最初のテキスト" }]);

    const [mCleared] = clearClipboardSelection(m2);
    const [, cmdsEmpty] = batchCopyClipboard(mCleared);
    expect(cmdsEmpty).toEqual([]);
  });

  it("toggles preview and commits delete with clips:delete runtime message", () => {
    const [m1] = toggleClipboardPreview(openClipboardModel, c1);
    expect(m1.panel.kind === "clipboard" && m1.panel.previewId).toEqual(just(c1));

    const [m2, delCmds] = startDeleteClip(m1, c1);
    expect(delCmds).toEqual([{ kind: "ScheduleDeleteClip", id: c1, delayMs: 140 }]);

    const [m3, commitCmds] = commitDeleteClip(m2, c1);
    expect(m3.clips.map((c) => c.id)).toEqual([c2]);
    expect(m3.panel.kind === "clipboard" && m3.panel.previewId).toEqual(nothing());
    expect(commitCmds).toEqual([
      { kind: "SendRuntimeMessage", message: { type: "clips:delete", id: c1 } },
    ]);
  });
});
