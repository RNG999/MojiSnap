import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT_DIR } from "../shared/files.mjs";
import { checkNaming } from "./naming.mjs";

describe("module/naming.mjs", () => {
  it("rejects underscores and vague names (helper/util/common), allows clear names", () => {
    const errs = checkNaming([
      path.join(ROOT_DIR, "src/shared/lib/bad_name.ts"),
      path.join(ROOT_DIR, "src/shared/lib/string-utils.ts"),
      path.join(ROOT_DIR, "src/shared/lib/common/foo.ts"),
      path.join(ROOT_DIR, "src/shared/lib/ocr-helper.ts"),
      path.join(ROOT_DIR, "src/shared/lib/math/median.ts"),
    ]);
    expect(errs).toHaveLength(4);
    expect(errs[0]).toContain("underscores '_' are forbidden");
    expect(errs[1]).toContain("vague name");
    expect(errs[2]).toContain("vague name");
    expect(errs[3]).toContain("vague name");
  });
});
