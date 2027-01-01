import { describe, expect, it } from "vitest";
import type { OcrResultResponse } from "../../../entities/ocr";
import { interpretAsync } from "../../../shared/api";
import { asJobId, err } from "../../../shared/model";
import { offscreenPerform } from "../../model/offscreen/ops";
import { offscreenCmdProgram } from "../../model/offscreen/program";
import {
  offscreenHandlers,
  registerCopyReply,
  registerRunReply,
  type OffscreenEnv,
} from "./interpreter";

function emptyEnv(): OffscreenEnv {
  return {
    chrome: { runtime: { id: "ext", sendMessage: async () => undefined } },
    reportProgress: () => {},
    cancelledJobs: new Set(),
    croppedImages: new Map(),
    pendingRunReplies: new Map(),
    pendingCopyReplies: new Map(),
  };
}

const jobId = asJobId("job-1");

describe("offscreen commands on the real handlers", () => {
  it("sees a job as cancelled from CancelJob until ReleaseJob", async () => {
    const env = emptyEnv();
    const cancelled = () =>
      interpretAsync(offscreenPerform({ kind: "ReadJobCancelled", jobId }), offscreenHandlers, env);

    expect(await cancelled()).toBe(false);
    await interpretAsync(offscreenCmdProgram({ kind: "CancelJob", jobId }), offscreenHandlers, env);
    expect(await cancelled()).toBe(true);
    await interpretAsync(offscreenPerform({ kind: "ReleaseJob", jobId }), offscreenHandlers, env);
    expect(await cancelled()).toBe(false);
  });

  it("answers the registered run request once", async () => {
    const env = emptyEnv();
    const replies: OcrResultResponse[] = [];
    registerRunReply(env, jobId, (response) => replies.push(response));
    const reply = offscreenCmdProgram({
      kind: "SendRunReply",
      jobId,
      response: { kind: "cancelled" },
    });

    await interpretAsync(reply, offscreenHandlers, env);
    await interpretAsync(reply, offscreenHandlers, env);
    expect(replies).toEqual([{ kind: "cancelled" }]);
  });

  it("answers the registered copy request once", async () => {
    const env = emptyEnv();
    const replies: { readonly ok: boolean }[] = [];
    registerCopyReply(env, "r1", (response) => replies.push(response));
    const reply = offscreenPerform({ kind: "SendCopyReply", requestId: "r1", ok: true });

    await interpretAsync(reply, offscreenHandlers, env);
    await interpretAsync(reply, offscreenHandlers, env);
    expect(replies).toEqual([{ ok: true }]);
  });

  it("fails to recognize a job whose image was never cropped", async () => {
    const recognized = await interpretAsync(
      offscreenPerform({ kind: "RecognizeText", jobId, dir: "auto" }),
      offscreenHandlers,
      emptyEnv(),
    );
    expect(recognized).toEqual(err("切り出した画像がありません"));
  });
});
