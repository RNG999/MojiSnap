import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decideWasmThreadCount } from "./threads";

const arbCores = fc.oneof(
  fc.double({ min: -8, max: 64, noNaN: true }),
  fc.constantFrom(Number.NaN, Infinity, -Infinity),
);

describe("decideWasmThreadCount", async () => {
  it("is 1 without shared memory, whatever the number of cores", async () => {
    await fc.assert(
      fc.property(arbCores, (cores) => {
        const facts = { canShareMemory: false, hardwareConcurrency: cores };
        expect(decideWasmThreadCount(facts)).toBe(1);
      }),
    );
  });

  it("with shared memory is the whole cores, kept between 1 and 4, and 2 when they are unknown", async () => {
    await fc.assert(
      fc.property(arbCores, (cores) => {
        const threads = decideWasmThreadCount({ canShareMemory: true, hardwareConcurrency: cores });
        const expected = Number.isFinite(cores) ? Math.max(1, Math.min(4, Math.floor(cores))) : 2;
        expect(threads).toBe(expected);
      }),
    );
  });
});
