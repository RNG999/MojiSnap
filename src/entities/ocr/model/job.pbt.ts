import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { asJobId, clampRatio, toSafeImageDataUrl } from "../../../shared/model";
import { parseRunningJobs, toStoredRunningJobs, type RunningJob } from "./job";

const arbSafeThumb = fc.constantFrom("", "data:image/jpeg;base64,AA==").map(toSafeImageDataUrl);

const arbRunningJob: fc.Arbitrary<RunningJob> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 24 }).map((s) => asJobId(s)),
  status: fc.string({ maxLength: 40 }),
  progress: fc.double({ min: 0, max: 1, noNaN: true }).map((n) => clampRatio(n)),
  thumb: arbSafeThumb,
});

const storedWithId = (id: unknown): unknown => [{ id, status: "s", progress: 0.5, thumb: "" }];

describe("parseRunningJobs Lens laws (PutGet & PutPut idempotence)", () => {
  it("satisfies PutGet round-trip through JSON storage and PutPut idempotence on arbitrary raw data", async () => {
    await fc.assert(
      fc.property(fc.array(arbRunningJob, { maxLength: 10 }), (jobs) => {
        const serialized: unknown = JSON.parse(JSON.stringify(toStoredRunningJobs(jobs)));
        expect(parseRunningJobs(serialized)).toEqual(jobs);
      }),
      { numRuns: 100 },
    );

    await fc.assert(
      fc.property(fc.anything(), (raw) => {
        const once = parseRunningJobs(raw);
        expect(parseRunningJobs(toStoredRunningJobs(once))).toEqual(once);
        for (const job of once) {
          expect(job.progress).toBeGreaterThanOrEqual(0);
          expect(job.progress).toBeLessThanOrEqual(1);
          expect(job.thumb.kind === "nothing" || job.thumb.value.startsWith("data:image/")).toBe(
            true,
          );
        }
      }),
      { numRuns: 100 },
    );
  });

  it("drops a stored entry whose id is empty or not a string", () => {
    expect(parseRunningJobs(storedWithId("a"))).toHaveLength(1);
    expect(parseRunningJobs(storedWithId(""))).toEqual([]);
    expect(parseRunningJobs(storedWithId(1))).toEqual([]);
  });
});
