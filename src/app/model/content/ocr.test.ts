import { describe, expect, it } from "vitest";
import { just } from "../../../shared/model";
import {
  handleCancelJob,
  handleCleanPaintReady,
  handleOcrProgress,
  handleOcrResponse,
  handleSelectRect,
} from "./ocr";
import { INITIAL_CONTENT_MODEL, INITIAL_OVERLAY_PANEL } from "./state";

const rect = { x: 10, y: 20, width: 100, height: 50 };

describe("content OCR TEA transitions", () => {
  it("runs SelectRect -> CleanPaintReady -> OcrProgress -> OcrResponse(ok)", () => {
    const [m1, c1] = handleSelectRect(
      { ...INITIAL_CONTENT_MODEL, panel: INITIAL_OVERLAY_PANEL },
      rect,
      false,
    );
    expect(m1.panel.kind).toBe("closed");
    expect(c1.some((c) => c.kind === "WaitCleanPaint")).toBe(true);

    const [m2, c2] = handleCleanPaintReady(m1, "job-1", rect, false);
    expect(m2.activeJobs["job-1"]).toBeDefined();
    expect(c2.some((c) => c.kind === "CaptureAndRunOcr")).toBe(true);

    const [m3] = handleOcrProgress(m2, "job-1", "認識中", 0.5);
    expect(m3.toasts[0]?.kind).toBe("progress");

    const [m4] = handleOcrResponse(
      m3,
      "job-1",
      just({
        kind: "ok",
        text: "抽出テキスト",
        copied: true,
        thumb: "",
      }),
    );
    expect(m4.activeJobs["job-1"]).toBeUndefined();
    expect(m4.toasts[0]?.kind).toBe("ok");
  });

  it("cancels active job and emits ocr:cancel message", () => {
    const [m1] = handleCleanPaintReady(INITIAL_CONTENT_MODEL, "job-2", rect, false);
    const [m2, cmds] = handleCancelJob(m1, "job-2");
    expect(m2.activeJobs["job-2"]?.cancelled).toBe(true);
    expect(
      cmds.some((c) => c.kind === "SendRuntimeMessage" && c.message.type === "ocr:cancel"),
    ).toBe(true);
  });
});
