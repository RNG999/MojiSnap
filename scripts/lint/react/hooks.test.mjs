import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoReactHooks } from "./hooks.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const MODEL = "src/entities/x/model/a.ts";
const VIEW = "src/widgets/x/ui/A.tsx";
const hookErrors = (code) => checkNoReactHooks([parse(VIEW, code)]);

describe("react/hooks.mjs", () => {
  it("catches a hook call", () => {
    expect(checkNoReactHooks([parse("src/a.tsx", "useState(0);")]).length).toBe(1);
  });

  it("rejects every hook, including ones React adds later", () => {
    for (const code of [
      'import { use } from "react";',
      'import { useActionState } from "react";',
      'import { useOptimistic as optimistic } from "react";',
      'import { useFormStatus } from "react-dom";',
      'import React from "react";',
      'import * as React from "react";',
      "class Panel extends Component { state = {}; }",
      "const Panel = class extends Component {};",
    ]) {
      expect(hookErrors(code), code).toHaveLength(1);
    }
  });

  it("accepts types and non-hook imports", () => {
    expect(hookErrors('import type { ReactNode, useState } from "react";')).toEqual([]);
    expect(hookErrors('import { Fragment, memo } from "react";')).toEqual([]);
    expect(hookErrors('import { createRoot } from "react-dom/client";')).toEqual([]);
    expect(checkNoReactHooks([parse(MODEL, "class Queue {}")])).toEqual([]);
  });
});
