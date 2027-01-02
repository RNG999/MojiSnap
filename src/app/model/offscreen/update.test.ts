import { assert, describe, expect, it } from "vitest";
import { asJobId, clampRatio, isNonEmptyRect, nothing, type JobId } from "../../../shared/model";
import {
  jobCallNo,
  receivedMsg,
  backgroundToOffscreen,
  type BackgroundToOffscreenRequest,
} from "../../../entities/messaging";
import type { OffscreenMsg } from "./msg";
import type { OcrRunRequest } from "./signature";
import { INITIAL_OFFSCREEN_MODEL } from "./state";
import { updateOffscreen } from "./update";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

const MAX_CANCELLED_JOBS = 64;

const rect = { x: 0, y: 0, width: 10, height: 10 };

function requestFor(jobId: JobId, tabId = 1): OcrRunRequest {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return {
    jobId,
    tabId,
    dataUrl: "data:image/png;base64,AA==",
    rect,
    scale: { kind: "viewport", size: { width: 800, height: 600 } },
    writingMode: "auto",
  };
}

const told = (msg: BackgroundToOffscreenRequest): OffscreenMsg => ({
  kind: "Background",
  msg: receivedMsg(backgroundToOffscreen, msg, "r1", OWN),
});
const ran = (request: OcrRunRequest): OffscreenMsg =>
  told({ target: "offscreen", kind: "ocr:run", ...request });
const cancelled = (jobId: JobId): OffscreenMsg =>
  told({ target: "offscreen", kind: "ocr:cancel", jobId });

const CONFIRMED = { kind: "Reply", callNo: "request:r1", response: { ok: true } };

const cancelledReply = (jobId: JobId) => ({
  kind: "Reply",
  callNo: jobCallNo(jobId),
  response: { kind: "cancelled" },
});

describe("updateOffscreen transitions", () => {
  it("throttles identical mid-progress updates within 100ms and emits after 100ms or status change", () => {
    const j1 = asJobId("j1");
    const [m1] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, ran(requestFor(j1, 7)));
    expect(m1.active).toEqual({
      kind: "running",
      jobId: j1,
      tabId: 7,
      lastProgressSentAt: 0,
      lastProgressStatus: nothing(),
    });

    const [m2, c2] = updateOffscreen(m1, {
      kind: "ProgressEmitted",
      status: "",
      progress: 0.2,
      now: 100,
    });
    expect(c2).toEqual([
      {
        target: "background",
        kind: "ocr:progress",
        jobId: j1,
        tabId: 7,
        status: "OCR処理中...",
        progress: clampRatio(0.2),
        thumb: nothing(),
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

  it("starts a job at once when idle, and the next waiting one when it finishes", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const [m1, c1] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, ran(requestFor(j1)));
    expect(c1).toEqual([{ kind: "RunOcrJob", request: requestFor(j1) }]);

    const [m2, c2] = updateOffscreen(m1, ran(requestFor(j2, 2)));
    expect(c2).toEqual([]);
    expect(m2.queue).toEqual([requestFor(j2, 2)]);

    const [m3, c3] = updateOffscreen(m2, { kind: "JobFinished", jobId: j1 });
    expect(c3).toEqual([{ kind: "RunOcrJob", request: requestFor(j2, 2) }]);
    expect(m3.active).toMatchObject({ kind: "running", jobId: j2, tabId: 2 });
    expect(m3.queue).toEqual([]);

    const [m4, c4] = updateOffscreen(m3, { kind: "JobFinished", jobId: j2 });
    expect(c4).toEqual([]);
    expect(m4).toEqual(INITIAL_OFFSCREEN_MODEL);
  });

  it("aborts the running job, and replies to a waiting or not yet arrived one as cancelled", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const j3 = asJobId("j3");
    const [m1] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, ran(requestFor(j1)));
    const [m2] = updateOffscreen(m1, ran(requestFor(j2)));

    const [m3, waiting] = updateOffscreen(m2, cancelled(j2));
    expect(waiting).toEqual([cancelledReply(j2), CONFIRMED]);
    expect(m3.queue).toEqual([]);
    expect(m3.cancelledJobIds).toEqual([]);

    const [m4, running] = updateOffscreen(m3, cancelled(j1));
    expect(running).toEqual([{ kind: "CancelJob", jobId: j1 }, CONFIRMED]);
    expect(m4.cancelledJobIds).toEqual([j1]);
    expect(updateOffscreen(m4, cancelled(j1))).toEqual([m4, [CONFIRMED]]);

    const [m5, early] = updateOffscreen(m4, cancelled(j3));
    expect(early).toEqual([CONFIRMED]);
    const [m6, arrived] = updateOffscreen(m5, ran(requestFor(j3)));
    expect(arrived).toEqual([cancelledReply(j3)]);
    expect(m6.queue).toEqual([]);
    expect(m6.cancelledJobIds).toEqual([j1]);
  });

  it("keeps other active/cancelled jobs intact when an unrelated job finishes", () => {
    const j1 = asJobId("j1");
    const j2 = asJobId("j2");
    const [m1] = updateOffscreen(INITIAL_OFFSCREEN_MODEL, ran(requestFor(j1)));
    const [m2] = updateOffscreen(m1, cancelled(j1));
    const [m3] = updateOffscreen(m2, cancelled(j2));

    const [m4] = updateOffscreen(m3, { kind: "JobFinished", jobId: j2 });
    expect(m4.active.kind).toBe("running");
    expect(m4.cancelledJobIds).toEqual([j1]);

    const [m5] = updateOffscreen(m4, { kind: "JobFinished", jobId: j1 });
    expect(m5.active.kind).toBe("idle");
    expect(m5.cancelledJobIds).toEqual([]);
  });

  it("forgets the oldest cancel once more than the limit are kept for jobs that never came", () => {
    const ids = Array.from({ length: MAX_CANCELLED_JOBS + 1 }, (_unused, i) => asJobId(`j${i}`));
    const model = ids.reduce(
      (acc, jobId) => updateOffscreen(acc, cancelled(jobId))[0],
      INITIAL_OFFSCREEN_MODEL,
    );
    expect(model.cancelledJobIds).toEqual(ids.slice(1));
  });

  it("hands warming and a clipboard write to their commands", () => {
    expect(
      updateOffscreen(INITIAL_OFFSCREEN_MODEL, told({ target: "offscreen", kind: "ocr:warm" }))[1],
    ).toEqual([{ kind: "WarmOcrEngine" }, CONFIRMED]);
    expect(
      updateOffscreen(
        INITIAL_OFFSCREEN_MODEL,
        told({ target: "offscreen", kind: "systemClipboard:write", text: "コピー" }),
      )[1],
    ).toEqual([{ kind: "WriteSystemClipboard", callNo: "request:r1", text: "コピー" }]);
  });
});
