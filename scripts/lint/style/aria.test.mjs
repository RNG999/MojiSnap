import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkAriaAttributes } from "./aria.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const VIEW = "src/widgets/x/ui/A.tsx";

/** [code, text the reported error must contain] */
const FORBIDDEN = [
  ["<div onClick={() => go()} />", "<div>"],
  ...["a", "button", "input", "select", "textarea"].map((tag) => [`<${tag} />`, `<${tag}>`]),
];

describe("style/aria.mjs", () => {
  it("requires aria-label on interactive JSX elements", () => {
    const missing = parse("src/widgets/x/A.tsx", "<button onClick={f}>Go</button>");
    const okBtn = parse("src/widgets/x/B.tsx", '<button aria-label="Go" onClick={f}>Go</button>');
    const stopPropOnly = parse(
      "src/widgets/x/C.tsx",
      "<img onClick={(e) => e.stopPropagation()} />",
    );
    expect(checkAriaAttributes([missing]).length).toBe(1);
    expect(checkAriaAttributes([okBtn, stopPropOnly])).toEqual([]);
  });

  it("reports every element it matches on when the label is missing", () => {
    for (const [code, expected] of FORBIDDEN) {
      const errors = checkAriaAttributes([parse(VIEW, code)]);
      expect(
        errors.some((error) => error.includes(expected)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });

  it("accepts aria-labelledby", () => {
    const code = '<button aria-labelledby="title" />';
    expect(checkAriaAttributes([parse(VIEW, code)]), code).toEqual([]);
  });
});
