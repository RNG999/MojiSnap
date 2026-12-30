import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeParseqLogits } from "./decoder";

describe("decodeParseqLogits (Fuzz)", () => {
  it("never crashes on arbitrary logits", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: 2, max: 16 }),
        (seqLen, vocabSize) => {
          const logits = new Float32Array(seqLen * vocabSize);
          for (let i = 0; i < logits.length; i++) {
            logits[i] = ((i * 37) % 21) - 10;
          }
          const charset = Array.from({ length: vocabSize - 1 }, (_, i) =>
            String.fromCharCode(65 + i),
          );
          const pred = decodeParseqLogits(logits, seqLen, vocabSize, charset);
          expect(pred.geoMeanProb).toBeGreaterThanOrEqual(0);
          expect(pred.geoMeanProb).toBeLessThanOrEqual(1);
        },
      ),
      { numRuns: 500 },
    );
  });
});
