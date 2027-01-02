import type { AssetFailureReason, OcrFailure, OcrStepFailure } from "../../../entities/ocr";
import { describe, expect, it } from "vitest";
import { interpret } from "../../../shared/api";
import {
  clampRatio,
  err,
  ok,
  substFree,
  type AsyncHandler,
  type Result,
  nothing,
} from "../../../shared/model";
import type { OcrSignature } from "./signature";
import { buildOcrPipelineProgram, recognizeOcrProgram } from "./pipeline";
import { abortsAsFailure, pipelineWire } from "./wiring";

const NO_DEADLINE = Number.POSITIVE_INFINITY;

/** A failure as the line's own: these runs are never cancelled and never late. */
function asLineResult(end: Result<string, OcrFailure>): Result<string, OcrStepFailure> {
  if (end.ok) {
    return end;
  }
  const failure = end.error;
  return failure.kind === "failed" || failure.kind === "assetUnavailable"
    ? err(failure)
    : err({ kind: "failed", message: failure.kind });
}

const unavailable = (reason: AssetFailureReason): Result<undefined, OcrStepFailure> =>
  err({ kind: "assetUnavailable", file: "NDLmoji.yaml", reason });

/** Runs the whole program on one detected line; `cancelledFrom` and `clock` script the two reads. */
async function runWith(script: {
  readonly cancelledFrom?: number;
  readonly clock?: readonly number[];
  /** One outcome per EnsureVocab, in order; the vocabulary is there once they run out. */
  readonly vocab?: readonly Result<undefined, OcrStepFailure>[];
}) {
  const performed: string[] = [];
  const reads = { cancelled: 0, now: 0, vocab: 0 };
  const note =
    <T>(kind: string, outcome: T) =>
    async () => {
      performed.push(kind);
      return outcome;
    };
  const result = await interpret(
    recognizeOcrProgram("auto", 200, 100),
    {
      DetectDarkBackground: note("DetectDarkBackground", false),
      HasVisibleContent: note("HasVisibleContent", true),
      EnsureVocab: async () => {
        performed.push("EnsureVocab");
        reads.vocab += 1;
        return script.vocab?.[reads.vocab - 1] ?? ok(undefined);
      },
      DetectLines: note("DetectLines", ok([])),
      RunParseq: note(
        "RunParseq",
        ok({
          text: "行",
          geoMeanProb: clampRatio(0.99),
          minProb: clampRatio(0.99),
          charCount: 1,
        }),
      ),
      ReportProgress: note("ReportProgress", undefined),
      YieldToEventLoop: note("YieldToEventLoop", undefined),
      ReadCancelled: async () => {
        reads.cancelled += 1;
        return reads.cancelled >= (script.cancelledFrom ?? Number.POSITIVE_INFINITY);
      },
      ReadNow: async () => {
        reads.now += 1;
        return script.clock?.[Math.min(reads.now, script.clock.length) - 1] ?? 0;
      },
    },
    undefined,
  );
  return { result, performed };
}

describe("OCR pipeline (2-layer Wire architecture)", () => {
  it("tests abstract PipelineOp without any PARSeq dependency", async () => {
    const result = await interpret(
      buildOcrPipelineProgram("auto", 200, 100),
      {
        DetectDarkBackground: async () => false,
        HasVisibleContent: async () => true,
        EnsureVocab: async () => ok(undefined),
        DetectLines: async () =>
          ok([
            {
              x1: 0,
              y1: 0,
              x2: 100,
              y2: 20,
              w: 100,
              h: 20,
              cx: 50,
              cy: 10,
              score: 0.95,
              className: nothing(),
              firstModel: nothing(),
            },
          ]),
        RecognizeLine: async () => ok("抽象エフェクト経由の行"),
        ReportProgress: async () => undefined,
        YieldToEventLoop: async () => undefined,
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(result).toEqual(ok("抽象エフェクト経由の行"));
  });

  it("fuses with the production pipelineWire: wired program and wired handler agree", async () => {
    const ocrHandler: AsyncHandler<OcrSignature> = {
      DetectDarkBackground: async () => false,
      HasVisibleContent: async () => true,
      EnsureVocab: async () => ok(undefined),
      DetectLines: async () =>
        ok([
          {
            x1: 0,
            y1: 0,
            x2: 120,
            y2: 20,
            w: 120,
            h: 20,
            cx: 60,
            cy: 10,
            score: 0.95,
            className: nothing(),
            firstModel: nothing(),
          },
        ]),
      RunParseq: async () =>
        ok({
          text: "融合則テスト",
          geoMeanProb: clampRatio(0.97),
          minProb: clampRatio(0.93),
          charCount: 6,
        }),
      ReportProgress: async () => undefined,
      YieldToEventLoop: async () => undefined,
      ReadCancelled: async () => false,
      ReadNow: async () => 0,
    };

    const abstractProg = buildOcrPipelineProgram("auto", 200, 100);
    const lhs = await interpret(
      abortsAsFailure(substFree(pipelineWire(NO_DEADLINE), abstractProg)),
      ocrHandler,
      undefined,
    );
    const rhs = await interpret(
      abstractProg,
      {
        DetectDarkBackground: ocrHandler.DetectDarkBackground,
        HasVisibleContent: ocrHandler.HasVisibleContent,
        EnsureVocab: ocrHandler.EnsureVocab,
        DetectLines: ocrHandler.DetectLines,
        RecognizeLine: (op) =>
          interpret(abortsAsFailure(pipelineWire(NO_DEADLINE)(op)), ocrHandler, undefined).then(
            asLineResult,
          ),
        ReportProgress: ocrHandler.ReportProgress,
        YieldToEventLoop: ocrHandler.YieldToEventLoop,
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(lhs).toEqual(ok("融合則テスト"));
    expect(asLineResult(lhs)).toEqual(rhs);
  });

  it("returns empty string without running PARSeq when wired via substFree(pipelineWire, ...)", async () => {
    let parseqCalls = 0;
    const result = await interpret(
      recognizeOcrProgram("auto", 200, 100),
      {
        DetectDarkBackground: async () => false,
        HasVisibleContent: async () => false,
        EnsureVocab: async () => ok(undefined),
        DetectLines: async () => ok([]),
        RunParseq: async () => {
          parseqCalls++;
          return ok({
            text: "hidden",
            geoMeanProb: clampRatio(0.99),
            minProb: clampRatio(0.99),
            charCount: 6,
          });
        },
        ReportProgress: async () => undefined,
        YieldToEventLoop: async () => undefined,
        ReadCancelled: async () => false,
        ReadNow: async () => 0,
      },
      undefined,
    );
    expect(result).toEqual(ok(""));
    expect(parseqCalls).toBe(0);
  });

  it("ends with the failure of the step that failed, kind and all, and performs nothing more", async () => {
    const { result, performed } = await runWith({ vocab: [unavailable("hashMismatch")] });
    expect(result).toEqual(unavailable("hashMismatch"));
    expect(performed).toEqual(["DetectDarkBackground", "EnsureVocab"]);
  });

  it("tries once more when an asset was too slow or absent, and ends with what the second try gives", async () => {
    for (const reason of ["fetchTimedOut", "fetchFailed"] as const) {
      const recovered = await runWith({ vocab: [unavailable(reason)] });
      expect(recovered.result).toEqual(ok("行"));
      expect(recovered.performed.filter((kind) => kind === "EnsureVocab")).toHaveLength(2);

      const twice = await runWith({ vocab: [unavailable(reason), unavailable("hashMismatch")] });
      expect(twice.result).toEqual(unavailable("hashMismatch"));

      const never = await runWith({ vocab: [unavailable(reason), unavailable(reason)] });
      expect(never.result).toEqual(unavailable(reason));
      expect(never.performed).toEqual([
        "DetectDarkBackground",
        "EnsureVocab",
        "DetectDarkBackground",
        "EnsureVocab",
      ]);
    }
  });

  it("does not try again a job that was cancelled or ran out of time during the first try", async () => {
    const cancelled = await runWith({ vocab: [unavailable("fetchTimedOut")], cancelledFrom: 1 });
    expect(cancelled.result).toEqual(err({ kind: "cancelled" }));
    expect(cancelled.performed).toEqual(["DetectDarkBackground", "EnsureVocab"]);

    const late = await runWith({ vocab: [unavailable("fetchFailed")], clock: [1_000, 91_001] });
    expect(late.result).toEqual(err({ kind: "timedOut" }));
    expect(late.performed).toEqual(["DetectDarkBackground", "EnsureVocab"]);
  });

  it("runs to the end when the job is neither cancelled nor late", async () => {
    const { result, performed } = await runWith({});
    expect(result).toEqual(ok("行"));
    expect(performed.at(-1)).toBe("RunParseq");
  });

  it("ends with the reason as its error, and performs nothing more, once the job is cancelled", async () => {
    const first = await runWith({ cancelledFrom: 1 });
    expect(first.result).toEqual(err({ kind: "cancelled" }));
    expect(first.performed).toEqual(["DetectDarkBackground", "EnsureVocab"]);

    const third = await runWith({ cancelledFrom: 3 });
    expect(third.result).toEqual(err({ kind: "cancelled" }));
    expect(third.performed).toEqual([
      "DetectDarkBackground",
      "EnsureVocab",
      "ReportProgress",
      "YieldToEventLoop",
      "DetectLines",
    ]);
  });

  it("ends as timed out once the clock passes 90 seconds from the start, and not at 90 seconds", async () => {
    const late = await runWith({ clock: [1_000, 91_001] });
    expect(late.result).toEqual(err({ kind: "timedOut" }));
    expect(late.performed).toEqual(["DetectDarkBackground", "EnsureVocab"]);

    const onTime = await runWith({ clock: [1_000, 91_000] });
    expect(onTime.result).toEqual(ok("行"));
  });
});
