import { describe, expect, it, vi } from "vitest";
import { jobCallNo } from "../../../entities/messaging";
import { interpret } from "../../../shared/api";
import { asJobId, err } from "../../../shared/model";
import { offscreenPerform } from "../../model/offscreen/signature";
import { offscreenCmdProgram } from "../../model/offscreen/program";
import { acceptCall } from "../calls";
import { createOcrHost, offscreenHandlers, type OffscreenEnv } from "./interpreter";

function unexpectedElement(): never {
  throw new Error("no element is expected");
}

function emptyEnv(): OffscreenEnv {
  return {
    chrome: { runtime: { id: "ext", sendMessage: async () => undefined } },
    reportProgress: () => {},
    ocrHost: createOcrHost({
      crypto: { subtle: { digest: () => Promise.reject(new Error("no digest is expected")) } },
      navigator: {
        storage: { getDirectory: () => Promise.reject(new Error("no storage is expected")) },
      },
      fetchWithoutCredentials: () => Promise.reject(new Error("no fetch is expected")),
      Date: { now: () => 0 },
      setTimeout: () => undefined,
      document: { createElement: unexpectedElement },
      ort: {
        env: { wasm: { wasmPaths: "", numThreads: 1, simd: true }, logLevel: "error" },
        Tensor: vi.fn(),
        InferenceSession: { create: () => Promise.reject(new Error("no session is expected")) },
      },
      wasm: {
        paths: "",
        canShareMemory: false,
        hardwareConcurrency: 1,
      },
    }),
    document: {
      createElement: unexpectedElement,
      body: { append: unexpectedElement },
      execCommand: unexpectedElement,
    },
    cancelledJobs: new Set(),
    croppedImages: new Map(),
    pendingCalls: new Map(),
  };
}

const jobId = asJobId("job-1");

describe("offscreen commands on the real handlers", () => {
  it("sees a job as cancelled from CancelJob until ReleaseJob", async () => {
    const env = emptyEnv();
    const cancelled = () =>
      interpret(offscreenPerform({ kind: "ReadJobCancelled", jobId }), offscreenHandlers, env);

    expect(await cancelled()).toBe(false);
    await interpret(offscreenCmdProgram({ kind: "CancelJob", jobId }), offscreenHandlers, env);
    expect(await cancelled()).toBe(true);
    await interpret(offscreenPerform({ kind: "ReleaseJob", jobId }), offscreenHandlers, env);
    expect(await cancelled()).toBe(false);
  });

  it("replies to a registered call once, refuses its number while it waits, and passes over one that is not waiting", async () => {
    const env = emptyEnv();
    const replies: unknown[] = [];
    const handedOn: string[] = [];
    const callNo = jobCallNo(jobId);
    const first = acceptCall(
      env,
      callNo,
      (response) => replies.push(response),
      () => handedOn.push("first"),
    );
    const second = acceptCall(
      env,
      callNo,
      () => replies.push("taken over"),
      () => handedOn.push("second"),
    );
    expect([first, second]).toEqual([true, false]);
    expect(handedOn).toEqual(["first"]);
    const reply = offscreenCmdProgram({ kind: "Reply", callNo, response: { kind: "cancelled" } });

    await interpret(reply, offscreenHandlers, env);
    await interpret(reply, offscreenHandlers, env);
    expect(replies).toEqual([{ kind: "cancelled" }]);
    expect(env.pendingCalls.size).toBe(0);
    expect(
      acceptCall(
        env,
        callNo,
        () => undefined,
        () => undefined,
      ),
    ).toBe(true);
  });

  it("fails to recognize a job whose image was never cropped", async () => {
    const recognized = await interpret(
      offscreenPerform({ kind: "RecognizeText", jobId, writingMode: "auto" }),
      offscreenHandlers,
      emptyEnv(),
    );
    expect(recognized).toEqual(err({ kind: "failed", message: "切り出した画像がありません" }));
  });
});
