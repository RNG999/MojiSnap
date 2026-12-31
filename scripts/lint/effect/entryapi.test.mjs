import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkEntrypointApiImports } from "./entryapi.mjs";

const ENTRY = "src/app/entrypoints/background/index.ts";
const errorsOf = (rel, code) => checkEntrypointApiImports([parseModule(rel, code)]);

describe("checkEntrypointApiImports", () => {
  it("lets an entrypoint import the handlers and nothing else of the api layer or a feature", () => {
    expect(
      errorsOf(ENTRY, 'import { backgroundHandlers } from "../../api/background/interpreter";'),
    ).toEqual([]);
    expect(errorsOf(ENTRY, 'import { startProgram } from "../../../shared/api";')).toEqual([]);

    const helper = errorsOf(ENTRY, 'import { deleteClip } from "../../api/background/clip";');
    expect(helper).toHaveLength(1);
    expect(helper[0]).toContain("src/app/api/background/clip");
    expect(errorsOf(ENTRY, 'import { sendToOffscreen } from "../../api/channels";')).toHaveLength(
      1,
    );
    expect(errorsOf(ENTRY, 'export * from "../../api/background/tab";')).toHaveLength(1);
    expect(errorsOf(ENTRY, 'import { warmNdlOcr } from "../../../features/ocr";')).toHaveLength(1);
    expect(errorsOf(ENTRY, 'const tab = await import("../../api/background/tab");')).toHaveLength(
      1,
    );
  });

  it("fails closed on an import it cannot decide, and judges entrypoints only", () => {
    expect(errorsOf(ENTRY, "const tab = await import(name);")).toHaveLength(1);
    expect(
      errorsOf("src/app/api/background/interpreter.ts", 'import { deleteClip } from "./clip";'),
    ).toEqual([]);
  });
});
