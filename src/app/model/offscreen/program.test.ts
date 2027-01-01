import { describe, expect, it } from "vitest";
import { interpretAsync } from "../../../shared/api";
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
import type { OffscreenAnswers, OffscreenOp } from "./ops";
import { offscreenCmdProgram } from "./program";

type Scripted = Partial<Omit<OffscreenAnswers, "ReadJobCancelled">> & {
  /** One answer per ReadJobCancelled, in order; false once they run out. */
  readonly cancelled?: readonly boolean[];
};

/** Handlers that touch nothing: they record each op and answer from the script. */
function recording(
  script: Scripted,
  ops: OffscreenOp[],
): AsyncHandler<OffscreenOp, OffscreenAnswers> {
  const answer =
    <K extends Exclude<OffscreenOp["kind"], "ReadJobCancelled">>(
      kind: K,
      fallback: OffscreenAnswers[K],
    ) =>
    (op: OffscreenOp) => {
      ops.push(op);
      return script[kind] ?? fallback;
    };
  return {
    SendProgressToBackground: answer("SendProgressToBackground", undefined),
    ReadJobCancelled: () =>
      script.cancelled?.[ops.filter((op) => op.kind !== "ReadJobCancelled").length] ?? false,
    CancelJob: answer("CancelJob", undefined),
    CropImage: answer("CropImage", ok(nothing())),
    RecognizeText: answer("RecognizeText", ok("認識テキスト")),
    CopyText: answer("CopyText", true),
    ReleaseJob: answer("ReleaseJob", undefined),
    SendRunReply: answer("SendRunReply", undefined),
    WarmOcrEngine: answer("WarmOcrEngine", undefined),
    SendCopyReply: answer("SendCopyReply", undefined),
  };
}

const jobId = asJobId("job-1");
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
      dir: "auto",
    },
  };
}

function sampleThumb(): Maybe<SafeImageDataUrl> {
  const [thumb] = ["data:image/jpeg;base64,AA=="].filter(isSafeImageDataUrl);
  return thumb === undefined ? nothing() : just(thumb);
}

async function run(cmd: OffscreenCmd, script: Scripted = {}) {
  const ops: OffscreenOp[] = [];
  const outcome = await interpretAsync(offscreenCmdProgram(cmd), recording(script, ops));
  return { trace: ops.map((op) => op.kind), ops, outcome };
}

const finished = just({ kind: "JobFinished", jobId });

describe("offscreenCmdProgram", () => {
  it("crops, recognizes, copies, releases the job and replies, in that order", async () => {
    const { trace, ops, outcome } = await run(runCmd());
    expect(trace).toEqual(["CropImage", "RecognizeText", "CopyText", "ReleaseJob", "SendRunReply"]);
    expect(ops.at(-1)).toEqual({
      kind: "SendRunReply",
      jobId,
      response: { kind: "ok", text: "認識テキスト", copied: true, thumb: nothing() },
    });
    expect(outcome).toEqual(finished);
  });

  it("reports the thumbnail before recognizing, and returns it with the text", async () => {
    const thumb = sampleThumb();
    expect(thumb.kind).toBe("just");
    const { ops } = await run(runCmd(), { CropImage: ok(thumb), CopyText: false });
    expect(ops[1]).toEqual({
      kind: "SendProgressToBackground",
      message: {
        target: "background",
        kind: "ocr:progress",
        jobId,
        tabId: 4,
        status: "レイアウト解析中...",
        progress: 0,
        thumb,
      },
    });
    expect(ops.at(-1)).toMatchObject({
      response: { kind: "ok", text: "認識テキスト", copied: false, thumb },
    });
  });

  it("does not copy an empty text", async () => {
    const { trace, ops } = await run(runCmd(), { RecognizeText: ok("") });
    expect(trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "SendRunReply"]);
    expect(ops.at(-1)).toMatchObject({
      response: { kind: "ok", text: "", copied: false, thumb: nothing() },
    });
  });

  it("replies with the error of the failing step, and still releases the job", async () => {
    const crop = await run(runCmd(), { CropImage: err("範囲外") });
    expect(crop.trace).toEqual(["CropImage", "ReleaseJob", "SendRunReply"]);
    expect(crop.ops.at(-1)).toMatchObject({ response: { kind: "error", error: "範囲外" } });
    expect(crop.outcome).toEqual(finished);

    const recognize = await run(runCmd(), { RecognizeText: err("timeout") });
    expect(recognize.trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "SendRunReply"]);
    expect(recognize.ops.at(-1)).toMatchObject({ response: { kind: "error", error: "timeout" } });
  });

  it("replies cancelled as soon as the job is seen cancelled, whatever the step answered", async () => {
    const cancelled = { response: { kind: "cancelled" } };

    const before = await run(runCmd(), { cancelled: [true] });
    expect(before.trace).toEqual(["ReleaseJob", "SendRunReply"]);
    expect(before.ops.at(-1)).toMatchObject(cancelled);

    const afterCrop = await run(runCmd(), { cancelled: [false, true] });
    expect(afterCrop.trace).toEqual(["CropImage", "ReleaseJob", "SendRunReply"]);
    expect(afterCrop.ops.at(-1)).toMatchObject(cancelled);

    const afterRecognize = await run(runCmd(), {
      cancelled: [false, false, true],
      RecognizeText: err("cancelled"),
    });
    expect(afterRecognize.trace).toEqual([
      "CropImage",
      "RecognizeText",
      "ReleaseJob",
      "SendRunReply",
    ]);
    expect(afterRecognize.ops.at(-1)).toMatchObject(cancelled);
    expect(afterRecognize.outcome).toEqual(finished);
  });

  it("copies the text and replies with whether it worked", async () => {
    const { ops, outcome } = await run(
      { kind: "WriteClipboard", requestId: "r1", text: "コピー" },
      { CopyText: false },
    );
    expect(ops).toEqual([
      { kind: "CopyText", text: "コピー" },
      { kind: "SendCopyReply", requestId: "r1", ok: false },
    ]);
    expect(outcome).toEqual(nothing());
  });

  it("runs a command that is an operation as that operation, without a message", async () => {
    const { trace, outcome } = await run({ kind: "CancelJob", jobId });
    expect(trace).toEqual(["CancelJob"]);
    expect(outcome).toEqual(nothing());
  });
});
