import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoRawHtmlInjection } from "./xss.mjs";

function parseFixture(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program };
}

describe("effect/xss.mjs (raw HTML injection static ban)", () => {
  it("rejects innerHTML, outerHTML, insertAdjacentHTML, document.write/writeln, and dangerouslySetInnerHTML", () => {
    const badDom = parseFixture(
      "src/widgets/x/ui/bad.ts",
      `
        el.innerHTML = s;
        el.outerHTML = s;
        el.insertAdjacentHTML("beforeend", s);
        document.write(s);
        document.writeln(s);
      `,
    );
    const domErrs = checkNoRawHtmlInjection([badDom]);
    expect(domErrs).toHaveLength(5);
    expect(domErrs.some((e) => e.includes(".innerHTML"))).toBe(true);
    expect(domErrs.some((e) => e.includes(".outerHTML"))).toBe(true);
    expect(domErrs.some((e) => e.includes(".insertAdjacentHTML"))).toBe(true);
    expect(domErrs.some((e) => e.includes("document.write()"))).toBe(true);
    expect(domErrs.some((e) => e.includes("document.writeln()"))).toBe(true);

    const badJsx = parseFixture(
      "src/widgets/x/ui/Bad.tsx",
      "export const Bad = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;",
    );
    const jsxErrs = checkNoRawHtmlInjection([badJsx]);
    expect(jsxErrs).toHaveLength(1);
    expect(jsxErrs[0]).toContain("dangerouslySetInnerHTML");
  });

  it("allows safe DOM/React text rendering and non-document write methods", () => {
    const good = parseFixture(
      "src/widgets/x/ui/Good.tsx",
      `
        export function render(el: HTMLElement, stream: { write: (v: string) => void }, text: string) {
          el.textContent = text;
          stream.write(text);
          return <span>{text}</span>;
        }
      `,
    );
    expect(checkNoRawHtmlInjection([good])).toEqual([]);
  });
});
