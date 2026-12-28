import { describe, expect, it } from "vitest";
import { clampRatio, err, interpretAsync, ok } from "../../../shared/model";
import { recognizeLineProgram } from "./cascade";
import type { DetectedBox, ParseqModelKey, ParseqPrediction } from "./types";

function makeBox(w: number, h: number): DetectedBox {
  return { x1: 0, y1: 0, x2: w, y2: h, w, h, cx: w / 2, cy: h / 2, score: 0.95 };
}

function pred(text: string, geo = 0.96, min = 0.9): ParseqPrediction {
  return {
    text,
    geoMeanProb: clampRatio(geo),
    minProb: clampRatio(min),
    charCount: Array.from(text).length,
  };
}

describe("recognizeLineProgram (cascade + TTA)", () => {
  it("uses parseq30 directly for short high-confidence lines", async () => {
    const calls: ParseqModelKey[] = [];
    const res = await interpretAsync(recognizeLineProgram(makeBox(120, 20), false, false), {
      DetectDarkBackground: async () => false,
      HasVisibleContent: async () => true,
      EnsureConfigs: async () => ok(undefined),
      DetectLines: async () => ok([]),
      RunParseq: async ({ modelKey }) => {
        calls.push(modelKey);
        return ok(pred("短い行"));
      },
      ReportProgress: async () => undefined,
      YieldFrame: async () => undefined,
      CheckAbort: async () => undefined,
    });
    expect(res).toEqual(ok("短い行"));
    expect(calls).toEqual(["parseq30"]);
  });

  it("escalates from parseq30 to parseq50 when charCount >= 22 and degrades gracefully on offline error", async () => {
    const long25 = "あ".repeat(25);
    const calls: ParseqModelKey[] = [];
    const res = await interpretAsync(recognizeLineProgram(makeBox(120, 20), false, false), {
      DetectDarkBackground: async () => false,
      HasVisibleContent: async () => true,
      EnsureConfigs: async () => ok(undefined),
      DetectLines: async () => ok([]),
      RunParseq: async ({ modelKey }) => {
        calls.push(modelKey);
        if (modelKey === "parseq30") {
          return ok(pred(long25));
        }
        return err("offline");
      },
      ReportProgress: async () => undefined,
      YieldFrame: async () => undefined,
      CheckAbort: async () => undefined,
    });
    expect(res).toEqual(ok(long25));
    expect(calls).toEqual(["parseq30", "parseq50"]);
  });

  it("triggers selective TTA contrast normalization on low confidence and keeps better candidate", async () => {
    const modes: boolean[] = [];
    const res = await interpretAsync(recognizeLineProgram(makeBox(120, 20), false, false), {
      DetectDarkBackground: async () => false,
      HasVisibleContent: async () => true,
      EnsureConfigs: async () => ok(undefined),
      DetectLines: async () => ok([]),
      RunParseq: async ({ normalizeContrast }) => {
        modes.push(normalizeContrast);
        return normalizeContrast ? ok(pred("改善済み", 0.97, 0.92)) : ok(pred("曖昧", 0.7, 0.4));
      },
      ReportProgress: async () => undefined,
      YieldFrame: async () => undefined,
      CheckAbort: async () => undefined,
    });
    expect(res).toEqual(ok("改善済み"));
    expect(modes).toEqual([false, true]);
  });
});
