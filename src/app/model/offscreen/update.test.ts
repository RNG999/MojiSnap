import { describe, expect, it } from "vitest";
import { asJobId, clampRatio } from "../../../shared/model";
import { INITIAL_OFFSCREEN_MODEL } from "./state";
import { updateOffscreen } from "./update";

describe("Offscreen Mealy updateOffscreen transitions", () => {
  it("throttles identical mid-progress updates within 100ms and emits after 100ms or status change", () => {
    const j1 = asJobId("j1");
    const [m1] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, {
      kind: "JobStarted",
      jobId: j1,
      tabId: 7,
    });
    expect(m1.active).toEqual({
      kind: "running",
      jobId: j1,
      tabId: 7,
      lastProgressSentAt: 0,
      lastProgressStatus: "",
    });

    const [m2, c2] = updateOffscreen(m1, {
      kind: "ProgressEmitted",
      status: "",
      progress: 0.2,
      now: 100,
    });
    expect(c2).toEqual([
      {
        kind: "SendProgressToBg",
        message: {
          target: "background",
          kind: "ocr:progress",
          jobId: j1,
          tabId: 7,
          status: "OCR処理中...",
          progress: clampRatio(0.2),
          thumb: "",
        },
      },
    ]);

    const [, cThrottled] = updateOffscreen(m2, {
      kind: "ProgressEmitted",
      status: "OCR処理中...",
      progress: 0.3,
      now: 199,
    });
    expect(cThrottled).toEqual([]);

    const [, cAllowed] = updateOffscreen(m2, {
      kind: "ProgressEmitted",
      status: "OCR処理中...",
      progress: 0.4,
      now: 200,
    });
    expect(cAllowed).toHaveLength(1);

    const [, cBoundaryDone] = updateOffscreen(m2, {
      kind: "ProgressEmitted",
      status: "OCR処理中...",
      progress: 1,
      now: 150,
    });
    expect(cBoundaryDone).toHaveLength(1);
  });

  it("emits ThumbnailReady only when thumb is non-empty and job is not cancelled", () => {
    const j1 = asJobId("j1");
    const [, cEmpty] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, {
      kind: "ThumbnailReady",
      jobId: j1,
      tabId: 3,
      thumb: "",
    });
    expect(cEmpty).toEqual([]);

    const [, cOk] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, {
      kind: "ThumbnailReady",
      jobId: j1,
      tabId: 3,
      thumb: "data:image/jpeg;base64,AA==",
    });
    expect(cOk).toEqual([
      {
        kind: "SendProgressToBg",
        message: {
          target: "background",
          kind: "ocr:progress",
          jobId: j1,
          tabId: 3,
          status: "レイアウト解析中...",
          progress: 0,
          thumb: "data:image/jpeg;base64,AA==",
        },
      },
    ]);
  });

  it("keeps other active/cancelled jobs intact when an unrelated job finishes", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const [m1] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, {
      kind: "JobStarted",
      jobId: j1,
      tabId: 1,
    });
    const [m2] = updateOffscreen(m1, { kind: "CancelReceived", jobId: j1 });
    const [m3] = updateOffscreen(m2, { kind: "CancelReceived", jobId: j2 });

    const [m4] = updateOffscreen(m3, { kind: "JobFinished", jobId: j2 });
    expect(m4.active.kind).toBe("running");
    expect(m4.cancelledJobIds).toEqual([j1]);

    const [m5] = updateOffscreen(m4, { kind: "JobFinished", jobId: j1 });
    expect(m5.active.kind).toBe("idle");
    expect(m5.cancelledJobIds).toEqual([]);
  });
});
