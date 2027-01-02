import { describe, expect, it } from "vitest";
import { interpret } from "../../../shared/api";
import { clampRatio, err, just, ok, nothing, type Maybe } from "../../../shared/model";
import { recognizeLineProgram } from "./cascade";
import type { DetectedBox, ParseqModelKey, ParseqPrediction } from "./types";

function createBox(
  w: number,
  h: number,
  firstModel: Maybe<ParseqModelKey> = nothing(),
): DetectedBox {
  return {
    x1: 0,
    y1: 0,
    x2: w,
    y2: h,
    w,
    h,
    cx: w / 2,
    cy: h / 2,
    score: 0.95,
    className: nothing(),
    firstModel,
  };
}

function pred(text: string, geo = 0.96, min = 0.9): ParseqPrediction {
  return {
    text,
    geoMeanProb: clampRatio(geo),
    minProb: clampRatio(min),
    charCount: Array.from(text).length,
  };
}

async function started(box: DetectedBox, text: string): Promise<ParseqModelKey[]> {
  const calls: ParseqModelKey[] = [];
  await interpret(
    recognizeLineProgram(box, false, false),
    {
      RunParseq: async ({ modelKey }) => {
        calls.push(modelKey);
        return ok(pred(text));
      },
      AbortPoint: async () => undefined,
    },
    undefined,
  );
  return calls;
}

describe("recognizeLineProgram (ParseqOp minimal effect)", () => {
  it("routes by aspect ratio (<=13 -> parseq30, >13 -> parseq50, >36 -> parseq100) including vertical lines", async () => {
    // Short horizontal (aspect 6 <= 13) -> parseq30
    const cShort: ParseqModelKey[] = [];
    const rShort = await interpret(
      recognizeLineProgram(createBox(120, 20), false, false),
      {
        RunParseq: async ({ modelKey }) => {
          cShort.push(modelKey);
          return ok(pred("短い行"));
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(rShort).toEqual(ok("短い行"));
    expect(cShort).toEqual(["parseq30"]);

    // Medium vertical (aspect 300/20 = 15 > 13) -> parseq50 -> escalates to parseq100 when >= 45 chars
    const long46 = "あ".repeat(46);
    const cMed: ParseqModelKey[] = [];
    const rMed = await interpret(
      recognizeLineProgram(createBox(20, 300), true, false),
      {
        RunParseq: async ({ modelKey }) => {
          cMed.push(modelKey);
          return modelKey === "parseq50" ? ok(pred(long46)) : ok(pred("確定長文"));
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(rMed).toEqual(ok("確定長文"));
    expect(cMed).toEqual(["parseq50", "parseq100"]);

    // Very wide (aspect 740/20 = 37 > 36) -> parseq100 directly
    const cWide: ParseqModelKey[] = [];
    const rWide = await interpret(
      recognizeLineProgram(createBox(740, 20), false, false),
      {
        RunParseq: async ({ modelKey }) => {
          cWide.push(modelKey);
          return ok(pred("超長文"));
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(rWide).toEqual(ok("超長文"));
    expect(cWide).toEqual(["parseq100"]);

    // Primary error propagates cleanly
    const rErr = await interpret(
      recognizeLineProgram(createBox(120, 20), false, false),
      {
        RunParseq: async () => err({ kind: "failed", message: "model load failed" }),
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(rErr).toEqual(err({ kind: "failed", message: "model load failed" }));
  });

  it("starts from the model the detector predicts, whatever the shape of the line", async () => {
    expect(await started(createBox(120, 20, just("parseq100")), "短い行")).toEqual(["parseq100"]);
    expect(await started(createBox(740, 20, just("parseq30")), "短い行")).toEqual(["parseq30"]);
    expect(await started(createBox(120, 20, just("parseq50")), "短い行")).toEqual(["parseq50"]);
    expect(await started(createBox(740, 20, just("parseq30")), "あ".repeat(22))).toEqual([
      "parseq30",
      "parseq50",
    ]);
  });

  it("escalates parseq30 -> parseq50 -> parseq100 and degrades gracefully on offline error", async () => {
    const long25 = "あ".repeat(25);
    const callsOffline: ParseqModelKey[] = [];
    const offlineResult = await interpret(
      recognizeLineProgram(createBox(120, 20), false, false),
      {
        RunParseq: async ({ modelKey }) => {
          callsOffline.push(modelKey);
          return modelKey === "parseq30"
            ? ok(pred(long25))
            : err({ kind: "failed", message: "offline" });
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(offlineResult).toEqual(ok(long25));
    expect(callsOffline).toEqual(["parseq30", "parseq50"]);

    const long46 = "い".repeat(46);
    const calls3Stage: ParseqModelKey[] = [];
    const res3Stage = await interpret(
      recognizeLineProgram(createBox(120, 20), false, false),
      {
        RunParseq: async ({ modelKey }) => {
          calls3Stage.push(modelKey);
          if (modelKey === "parseq30") {
            return ok(pred(long25));
          }
          if (modelKey === "parseq50") {
            return ok(pred(long46));
          }
          return ok(pred("100結果"));
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(res3Stage).toEqual(ok("100結果"));
    expect(calls3Stage).toEqual(["parseq30", "parseq50", "parseq100"]);
  });

  it("runs selective TTA stages (contrast -> wide pad -> wider model fallback) and keeps best candidate", async () => {
    // Stage 1 recovers immediately
    const modes: boolean[] = [];
    const r1 = await interpret(
      recognizeLineProgram(createBox(120, 20), false, false),
      {
        RunParseq: async ({ normalizeContrast }) => {
          modes.push(normalizeContrast);
          return normalizeContrast ? ok(pred("改善済み", 0.97, 0.92)) : ok(pred("曖昧", 0.7, 0.4));
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(r1).toEqual(ok("改善済み"));
    expect(modes).toEqual([false, true]);

    // Stage 1 & 2 stay low confidence -> Stage 3 falls back from parseq30 to parseq50 (aspect 6 >= 5)
    const trace: string[] = [];
    const r3 = await interpret(
      recognizeLineProgram(createBox(120, 20), false, false),
      {
        RunParseq: async ({ modelKey, pad, normalizeContrast }) => {
          trace.push(`${modelKey}:p${pad}:n${normalizeContrast ? 1 : 0}`);
          if (modelKey === "parseq50") {
            return ok(pred("幅広確定", 0.96, 0.9));
          }
          return ok(pred("低確信", 0.7, 0.4));
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(r3).toEqual(ok("幅広確定"));
    expect(trace).toEqual(["parseq30:p2:n0", "parseq30:p2:n1", "parseq30:p5:n0", "parseq50:p2:n0"]);

    // Stage 3 fallback from parseq50 to parseq100 when aspect >= 18
    const trace50: ParseqModelKey[] = [];
    const r50 = await interpret(
      recognizeLineProgram(createBox(400, 20), false, false),
      {
        RunParseq: async ({ modelKey }) => {
          trace50.push(modelKey);
          return modelKey === "parseq100"
            ? ok(pred("100確定", 0.95, 0.9))
            : ok(pred("低確信", 0.65, 0.4));
        },
        AbortPoint: async () => undefined,
      },
      undefined,
    );
    expect(r50).toEqual(ok("100確定"));
    expect(trace50).toEqual(["parseq50", "parseq50", "parseq50", "parseq100"]);
  });
});
