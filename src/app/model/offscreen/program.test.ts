import { assert, describe, expect, it, vi } from "vitest";
import { jobCallNo, receivedMsg, backgroundToOffscreen } from "../../../entities/messaging";
import { interpret, runCmdPrograms, startProgram } from "../../../shared/api";
import {
  asJobId,
  err,
  isNonEmptyRect,
  isSafeImageDataUrl,
  just,
  nothing,
  ok,
  type AsyncHandler,
  type Maybe,
  type SafeImageDataUrl,
} from "../../../shared/model";
import type { OffscreenCmd } from "./cmd";
import type { OffscreenOp, OffscreenSignature } from "./signature";
import { offscreenCmdProgram, offscreenKilledProgram } from "./program";
import { INITIAL_OFFSCREEN_MODEL } from "./state";
import { updateOffscreen } from "./update";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

type OffscreenOutcomes = { readonly [K in keyof OffscreenSignature]: OffscreenSignature[K]["out"] };

type Scripted = Partial<Omit<OffscreenOutcomes, "ReadJobCancelled">> & {
  /** One outcome per ReadJobCancelled, in order; false once they run out. */
  readonly cancelled?: readonly boolean[];
};

/** Handlers that touch nothing: they record each op and give its outcome from the script. */
function recording(script: Scripted, ops: OffscreenOp[]): AsyncHandler<OffscreenSignature> {
  const scriptedOr =
    <K extends Exclude<OffscreenOp["kind"], "ReadJobCancelled">>(
      kind: K,
      fallback: OffscreenOutcomes[K],
    ) =>
    (op: OffscreenOp) => {
      ops.push(op);
      return script[kind] ?? fallback;
    };
  return {
    "ocr:progress": scriptedOr("ocr:progress", undefined),
    ReadJobCancelled: () =>
      script.cancelled?.[ops.filter((op) => op.kind !== "ReadJobCancelled").length] ?? false,
    CancelJob: scriptedOr("CancelJob", undefined),
    CropImage: scriptedOr("CropImage", ok(nothing())),
    RecognizeText: scriptedOr("RecognizeText", ok("認識テキスト")),
    CopyText: scriptedOr("CopyText", true),
    ReleaseJob: scriptedOr("ReleaseJob", undefined),
    WarmOcrEngine: scriptedOr("WarmOcrEngine", undefined),
    Reply: scriptedOr("Reply", undefined),
  };
}

const jobId = asJobId("job-1");
const writeCallNo = receivedMsg(
  backgroundToOffscreen,
  { target: "offscreen", kind: "systemClipboard:write", text: "コピー" },
  "r1",
  OWN,
).callNo;
const rect = { x: 0, y: 0, width: 10, height: 10 };

function runCmd(): OffscreenCmd {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return {
    kind: "RunOcrJob",
    request: {
      jobId,
      tabId: 4,
      dataUrl: "data:image/png;base64,AA==",
      rect,
      scale: { kind: "viewport", size: { width: 800, height: 600 } },
      writingMode: "auto",
    },
  };
}

function sampleThumb(): Maybe<SafeImageDataUrl> {
  const [thumb] = ["data:image/jpeg;base64,AA=="].filter(isSafeImageDataUrl);
  return thumb === undefined ? nothing() : just(thumb);
}

async function run(cmd: OffscreenCmd, script: Scripted = {}) {
  const ops: OffscreenOp[] = [];
  const endMsg = await interpret(offscreenCmdProgram(cmd), recording(script, ops), undefined);
  return { trace: ops.map((op) => op.kind), ops, endMsg };
}

const finished = just({ kind: "JobFinished", jobId });

/** The last thing done for a job whose recognition could not fetch an asset, for that reason. */
async function replyTo(reason: "fetchTimedOut" | "hashMismatch" | "fetchFailed") {
  const { ops, trace } = await run(runCmd(), {
    RecognizeText: err({ kind: "assetUnavailable", file: "deim.onnx", reason }),
  });
  expect(trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
  return ops.at(-1);
}

describe("offscreenCmdProgram", () => {
  it("crops, recognizes, copies, releases the job and replies, in that order", async () => {
    const { trace, ops, endMsg } = await run(runCmd());
    expect(trace).toEqual(["CropImage", "RecognizeText", "CopyText", "ReleaseJob", "Reply"]);
    expect(ops.at(-1)).toEqual({
      kind: "Reply",
      callNo: jobCallNo(jobId),
      response: { kind: "recognized", text: "認識テキスト", copied: true, thumb: nothing() },
    });
    expect(endMsg).toEqual(finished);
  });

  it("reports the thumbnail before recognizing, and returns it with the text", async () => {
    const thumb = sampleThumb();
    expect(thumb.kind).toBe("just");
    const { ops } = await run(runCmd(), { CropImage: ok(thumb), CopyText: false });
    expect(ops[1]).toEqual({
      target: "background",
      kind: "ocr:progress",
      jobId,
      tabId: 4,
      status: "レイアウト解析中...",
      progress: 0,
      thumb,
    });
    expect(ops.at(-1)).toMatchObject({
      response: { kind: "recognized", text: "認識テキスト", copied: false, thumb },
    });
  });

  it("does not copy an empty text", async () => {
    const { trace, ops } = await run(runCmd(), { RecognizeText: ok("") });
    expect(trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
    expect(ops.at(-1)).toMatchObject({
      response: { kind: "recognized", text: "", copied: false, thumb: nothing() },
    });
  });

  it("replies with the error of the failing step, and still releases the job", async () => {
    const crop = await run(runCmd(), { CropImage: err("範囲外") });
    expect(crop.trace).toEqual(["CropImage", "ReleaseJob", "Reply"]);
    expect(crop.ops.at(-1)).toMatchObject({ response: { kind: "error", error: "範囲外" } });
    expect(crop.endMsg).toEqual(finished);

    const recognize = await run(runCmd(), {
      RecognizeText: err({ kind: "failed", message: "timeout" }),
    });
    expect(recognize.trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
    expect(recognize.ops.at(-1)).toMatchObject({ response: { kind: "error", error: "timeout" } });
  });

  it("replies by the kind of failure of the recognition: cancelled, or an error that says it ran out of time", async () => {
    const cancelled = await run(runCmd(), { RecognizeText: err({ kind: "cancelled" }) });
    expect(cancelled.trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
    expect(cancelled.ops.at(-1)).toMatchObject({ response: { kind: "cancelled" } });

    const late = await run(runCmd(), { RecognizeText: err({ kind: "timedOut" }) });
    expect(late.ops.at(-1)).toMatchObject({
      response: {
        kind: "error",
        error: "OCR処理がタイムアウトしました。範囲を絞って再度お試しください",
      },
    });
    expect(late.endMsg).toEqual(finished);
  });

  it("words an asset that could not be fetched by why: too slow, other bytes, or none", async () => {
    expect(await replyTo("fetchTimedOut")).toMatchObject({
      response: {
        kind: "error",
        error:
          "モデル・設定（deim.onnx）の取得がタイムアウトしました。ネットワーク接続を確認してください",
      },
    });
    expect(await replyTo("hashMismatch")).toMatchObject({
      response: {
        kind: "error",
        error: "アセット（deim.onnx）の SHA-256 整合性検証に失敗しました",
      },
    });
    expect(await replyTo("fetchFailed")).toMatchObject({
      response: {
        kind: "error",
        error: "モデル・設定（deim.onnx）の取得に失敗しました。ネットワーク接続を確認してください",
      },
    });
  });

  it("replies cancelled as soon as the job is seen cancelled, whatever the step gave", async () => {
    const cancelled = { response: { kind: "cancelled" } };

    const before = await run(runCmd(), { cancelled: [true] });
    expect(before.trace).toEqual(["ReleaseJob", "Reply"]);
    expect(before.ops.at(-1)).toMatchObject(cancelled);

    const afterCrop = await run(runCmd(), { cancelled: [false, true] });
    expect(afterCrop.trace).toEqual(["CropImage", "ReleaseJob", "Reply"]);
    expect(afterCrop.ops.at(-1)).toMatchObject(cancelled);

    const afterRecognize = await run(runCmd(), {
      cancelled: [false, false, true],
      RecognizeText: err({ kind: "cancelled" }),
    });
    expect(afterRecognize.trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
    expect(afterRecognize.ops.at(-1)).toMatchObject(cancelled);
    expect(afterRecognize.endMsg).toEqual(finished);
  });

  it("copies the text and replies with whether it worked", async () => {
    const { ops, endMsg } = await run(
      { kind: "WriteSystemClipboard", callNo: writeCallNo, text: "コピー" },
      { CopyText: false },
    );
    expect(ops).toEqual([
      { kind: "CopyText", text: "コピー" },
      { kind: "Reply", callNo: writeCallNo, response: { ok: false } },
    ]);
    expect(endMsg).toEqual(nothing());
  });

  it("runs a command that is an operation as that operation, without a message", async () => {
    const { trace, endMsg } = await run({ kind: "CancelJob", jobId });
    expect(trace).toEqual(["CancelJob"]);
    expect(endMsg).toEqual(nothing());
  });
});

async function runKilled(cmd: OffscreenCmd) {
  const ops: OffscreenOp[] = [];
  const program = offscreenKilledProgram("handler broke")(cmd);
  return { ops, endMsg: await interpret(program, recording({}, ops), undefined) };
}

describe("offscreenKilledProgram", () => {
  it("releases a killed job, replies with the signal as its error, and ends the job", async () => {
    const { ops, endMsg } = await runKilled(runCmd());
    expect(ops).toEqual([
      { kind: "ReleaseJob", jobId },
      {
        kind: "Reply",
        callNo: jobCallNo(jobId),
        response: { kind: "error", error: "handler broke" },
      },
    ]);
    expect(endMsg).toEqual(finished);
  });

  it("replies to a killed clipboard write that it did not work", async () => {
    const { ops, endMsg } = await runKilled({
      kind: "WriteSystemClipboard",
      callNo: writeCallNo,
      text: "コピー",
    });
    expect(ops).toEqual([{ kind: "Reply", callNo: writeCallNo, response: { ok: false } }]);
    expect(endMsg).toEqual(nothing());
  });

  it("does nothing for a command that holds no job and no call", async () => {
    const { ops, endMsg } = await runKilled({ kind: "CancelJob", jobId });
    expect(ops).toEqual([]);
    expect(endMsg).toEqual(nothing());
  });
});

describe("a job whose handler rejects", () => {
  it("is released and answered with an error, and the next job in the queue starts", async () => {
    const ops: OffscreenOp[] = [];
    const broken: AsyncHandler<OffscreenSignature> = {
      ...recording({}, ops),
      CropImage: (op) => {
        ops.push(op);
        return op.jobId === jobId ? Promise.reject(new Error("crop broke")) : ok(nothing());
      },
    };
    const first = runCmd();
    const nextJobId = asJobId("job-2");
    const program = startProgram({
      init: [
        {
          ...INITIAL_OFFSCREEN_MODEL,
          active: {
            kind: "running",
            jobId,
            tabId: 4,
            lastProgressSentAt: 0,
            lastProgressStatus: nothing(),
          },
          queue: first.kind === "RunOcrJob" ? [{ ...first.request, jobId: nextJobId }] : [],
        },
        [first],
      ],
      update: updateOffscreen,
      run: runCmdPrograms(offscreenCmdProgram, offscreenKilledProgram, broken, undefined),
    });

    await vi.waitFor(() => expect(program.getState().active).toEqual({ kind: "idle" }), {
      interval: 1,
    });
    expect(ops.map((op) => (op.kind === "Reply" ? op.response : op.kind))).toEqual([
      "CropImage",
      "ReleaseJob",
      { kind: "error", error: "crop broke" },
      "CropImage",
      "RecognizeText",
      "CopyText",
      "ReleaseJob",
      { kind: "recognized", text: "認識テキスト", copied: true, thumb: nothing() },
    ]);
  });
});
