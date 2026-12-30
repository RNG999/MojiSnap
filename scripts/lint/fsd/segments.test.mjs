import { describe, expect, it } from "vitest";
import { checkAppSegmentEntries } from "./segments.mjs";

const entry = (name, dir) => ({ name, isDirectory: () => dir });

describe("fsd/segments.mjs", () => {
  it("rejects top-level files and non-standard segments under src/app/", () => {
    const errs = checkAppSegmentEntries([
      entry("api", true),
      entry("entrypoints", true),
      entry("model", true),
      entry("index.ts", false),
      entry("misc", true),
    ]);
    expect(errs).toHaveLength(2);
    expect(errs[0]).toContain("files cannot be placed directly under src/app/");
    expect(errs[1]).toContain("non-standard FSD segment");
  });
});
