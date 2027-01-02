import { assert, describe, expect, it } from "vitest";
import { jobCallNo, receivedMsg, backgroundToOffscreen } from "../../../entities/messaging";
import { interpret } from "../../../shared/api";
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
import { offscreenCmdProgram } from "./program";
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
  { target: "offscreen", kind: "clipboard:write", text: "コピー" },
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
  const endMsg = await interpret(offscreenCmdProgram(cmd), recording(script, ops), undefined);
  return { trace: ops.map((op) => op.kind), ops, endMsg };
}

const finished = just({ kind: "JobFinished", jobId });

describe("offscreenCmdProgram", () => {
  it("crops, recognizes, copies, releases the job and replies, in that order", async () => {
    const { trace, ops, endMsg } = await run(runCmd());
    expect(trace).toEqual(["CropImage", "RecognizeText", "CopyText", "ReleaseJob", "Reply"]);
    expect(ops.at(-1)).toEqual({
      kind: "Reply",
      callNo: jobCallNo(jobId),
      response: { kind: "ok", text: "認識テキスト", copied: true, thumb: nothing() },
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
      response: { kind: "ok", text: "認識テキスト", copied: false, thumb },
    });
  });

  it("does not copy an empty text", async () => {
    const { trace, ops } = await run(runCmd(), { RecognizeText: ok("") });
    expect(trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
    expect(ops.at(-1)).toMatchObject({
      response: { kind: "ok", text: "", copied: false, thumb: nothing() },
    });
  });

  it("replies with the error of the failing step, and still releases the job", async () => {
    const crop = await run(runCmd(), { CropImage: err("範囲外") });
    expect(crop.trace).toEqual(["CropImage", "ReleaseJob", "Reply"]);
    expect(crop.ops.at(-1)).toMatchObject({ response: { kind: "error", error: "範囲外" } });
    expect(crop.endMsg).toEqual(finished);

    const recognize = await run(runCmd(), { RecognizeText: err("timeout") });
    expect(recognize.trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
    expect(recognize.ops.at(-1)).toMatchObject({ response: { kind: "error", error: "timeout" } });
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
      RecognizeText: err("cancelled"),
    });
    expect(afterRecognize.trace).toEqual(["CropImage", "RecognizeText", "ReleaseJob", "Reply"]);
    expect(afterRecognize.ops.at(-1)).toMatchObject(cancelled);
    expect(afterRecognize.endMsg).toEqual(finished);
  });

  it("copies the text and replies with whether it worked", async () => {
    const { ops, endMsg } = await run(
      { kind: "WriteClipboard", callNo: writeCallNo, text: "コピー" },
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
