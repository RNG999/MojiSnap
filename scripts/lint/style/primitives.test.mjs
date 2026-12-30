import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkUiPrimitives } from "./primitives.mjs";

describe("style/primitives.mjs", () => {
  it("forbids raw interactive HTML tags outside shared/ui/components/", () => {
    const rawBtn = parseModule("src/widgets/x/A.tsx", '<button aria-label="Go">Go</button>');
    const rawInput = parseModule("src/widgets/x/B.tsx", '<input aria-label="Search" />');
    const inPrimitives = parseModule(
      "src/shared/ui/components/Button.tsx",
      '<button aria-label="Go">Go</button>',
    );
    const ssotBtn = parseModule("src/widgets/x/C.tsx", '<Button aria-label="Go">Go</Button>');
    expect(checkUiPrimitives([rawBtn]).length).toBe(1);
    expect(checkUiPrimitives([rawInput]).length).toBe(1);
    expect(checkUiPrimitives([inPrimitives, ssotBtn])).toEqual([]);
  });

  it("reports the other raw tags it matches on", () => {
    for (const tag of ["a", "select", "textarea"]) {
      const code = `<${tag} aria-label="x" />`;
      const errors = checkUiPrimitives([parseModule("src/widgets/x/ui/A.tsx", code)]);
      expect(
        errors.some((error) => error.includes(`raw <${tag}>`)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });
});
