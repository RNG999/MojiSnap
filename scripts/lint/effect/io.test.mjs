import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoDirectIo } from "./io.mjs";

const errorsIn = (code) => checkNoDirectIo([parseModule("src/features/x/api/a.ts", code)]);

describe("effect/io.mjs", () => {
  it("forbids importing the ONNX runtime, however it is spelled", () => {
    for (const code of [
      'import * as ort from "onnxruntime-web";',
      'import { InferenceSession } from "onnxruntime-web/wasm";',
      'export { Tensor } from "onnxruntime-web";',
    ]) {
      expect(errorsIn(code), code).toEqual([expect.stringContaining("direct import")]);
    }
  });

  it("allows its types and other modules", () => {
    for (const code of [
      'import type { Tensor } from "onnxruntime-web";',
      'import { run } from "./onnxruntime-web";',
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });
});
