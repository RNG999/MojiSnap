import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT_DIR } from "../shared/files.mjs";
import { checkSourceFileTypes } from "./filetype.mjs";

const at = (name) => path.join(ROOT_DIR, "src/shared/lib", name);

describe("soundness/filetype.mjs", () => {
  it("rejects every file the other rules would not parse", () => {
    const bad = ["a.mts", "a.cts", "a.js", "a.mjs", "a.jsx", "a.json", "linked-dir"];
    expect(checkSourceFileTypes(bad.map(at))).toHaveLength(bad.length);
    expect(checkSourceFileTypes(["a.ts", "a.tsx", "a.css.ts", "a.test.ts"].map(at))).toEqual([]);
  });
});
