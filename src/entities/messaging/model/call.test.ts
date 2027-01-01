import { describe, expect, it } from "vitest";
import { asJobId } from "../../../shared/model";
import {
  jobCallNo,
  receivedBackgroundToOffscreenMsg,
  receivedContentToBackgroundMsg,
  withReply,
} from "./call";

const jobId = asJobId("j1");

describe("the number a received message is answered under", () => {
  it("is the job's for a run, which its sender numbered", () => {
    const run = {
      target: "offscreen",
      kind: "ocr:run",
      jobId,
      tabId: 1,
      dataUrl: "data:image/png;base64,AA==",
      rect: { x: 0, y: 0, width: 1, height: 1 },
      scale: { kind: "viewport", size: { width: 8, height: 6 } },
      dir: "auto",
    } as const;
    expect(receivedBackgroundToOffscreenMsg<"ocr:run">(run, "f1")).toEqual({
      ...run,
      callNo: jobCallNo(jobId),
    });
  });

  it("is a fresh one for any other, and never a job's", () => {
    const cancel = { target: "offscreen", kind: "ocr:cancel", jobId } as const;
    const first = receivedBackgroundToOffscreenMsg<"ocr:cancel">(cancel, "f1");
    const second = receivedBackgroundToOffscreenMsg<"ocr:cancel">(cancel, "f2");

    expect(first).toEqual({ ...cancel, callNo: first.callNo });
    expect(first.callNo === second.callNo).toBe(false);
    expect([first.callNo, second.callNo]).not.toContain(jobCallNo(jobId));
    expect([first.callNo]).not.toContain(jobCallNo(asJobId("request:f1")));
  });

  it("adds the response of a call after the commands of the transition", () => {
    const { callNo } = receivedContentToBackgroundMsg<"ocr:cancel">(
      { kind: "ocr:cancel", jobId },
      "f1",
    );
    const response = { ok: true, cancelledCount: 1 };
    expect(withReply(["model", [{ kind: "Earlier" }]], callNo, response)).toEqual([
      "model",
      [{ kind: "Earlier" }, { kind: "Reply", callNo: "request:f1", response }],
    ]);
  });
});
