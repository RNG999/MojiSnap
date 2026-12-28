import { describe, expect, it } from "vitest";
import { clampRatio, interpretAsync, ok } from "../../../shared/model";
import { recognizeOcrProgram } from "./pipeline";

describe("recognizeOcrProgram", () => {
  it("returns empty string without running PARSeq when no lines and canvas is invisible", async () => {
    let parseqCalls = 0;
    const res = await interpretAsync(recognizeOcrProgram("auto", 200, 100), {
      DetectDarkBackground: async () => false,
      HasVisibleContent: async () => false,
      EnsureConfigs: async () => ok(undefined),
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
      YieldFrame: async () => undefined,
      CheckAbort: async () => undefined,
    });
    expect(res).toEqual(ok(""));
    expect(parseqCalls).toBe(0);
  });
});
