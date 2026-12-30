import { describe, expect, it } from "vitest";
import { isJobId } from "./brand";

describe("isJobId", () => {
  it("accepts a string that says something and rejects everything else", () => {
    expect(isJobId("job-1")).toBe(true);
    for (const raw of ["", 1, undefined, {}, ["job-1"]]) {
      expect(isJobId(raw), JSON.stringify(raw)).toBe(false);
    }
  });
});
