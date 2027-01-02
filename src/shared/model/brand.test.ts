import { describe, expect, expectTypeOf, it } from "vitest";
import { asClipId, asJobId, isClipId, isJobId } from "./brand";

describe("isClipId", () => {
  it("accepts a string that says something and rejects everything else", () => {
    expect(isClipId("c1")).toBe(true);
    for (const raw of ["", 1, undefined, {}]) {
      expect(isClipId(raw), JSON.stringify(raw)).toBe(false);
    }
  });
});

describe("isJobId", () => {
  it("accepts a string that says something and rejects everything else", () => {
    expect(isJobId("job-1")).toBe(true);
    for (const raw of ["", 1, undefined, {}, ["job-1"]]) {
      expect(isJobId(raw), JSON.stringify(raw)).toBe(false);
    }
  });
});

describe("asJobId and asClipId", () => {
  it("take a string the compiler can see is not empty, and nothing else", () => {
    expectTypeOf<Parameters<typeof asJobId<"job-1">>[0]>().toEqualTypeOf<"job-1">();
    expectTypeOf<Parameters<typeof asJobId<`${string}-${string}`>>[0]>().not.toBeNever();
    expectTypeOf<Parameters<typeof asJobId<"">>[0]>().toBeNever();
    expectTypeOf<Parameters<typeof asJobId<string>>[0]>().toBeNever();
    expectTypeOf<Parameters<typeof asClipId<"">>[0]>().toBeNever();
    expectTypeOf<Parameters<typeof asClipId<string>>[0]>().toBeNever();
  });

  it("mark what the guards of the same types accept", () => {
    expect(isJobId(asJobId("job-1"))).toBe(true);
    expect(isClipId(asClipId("clip-1"))).toBe(true);
    expect(isJobId("")).toBe(false);
    expect(isClipId("")).toBe(false);
  });
});
