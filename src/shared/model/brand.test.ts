import { describe, expect, it } from "vitest";
import { isClipId, isJobId } from "./brand";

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
