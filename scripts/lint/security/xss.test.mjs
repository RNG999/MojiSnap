import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoRawHtmlInjection } from "./xss.mjs";

function parseFixture(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program };
}

describe("security/xss.mjs (raw HTML injection static ban)", () => {
  it("forbids innerHTML, outerHTML, insertAdjacentHTML, document.write, and dangerouslySetInnerHTML", () => {
    const badInner = parseFixture("src/a.ts", 'el.innerHTML = "<img/>";');
    const badDoc = parseFixture("src/b.ts", 'document.write("x");');
    const badJsx = parseFixture("src/c.tsx", '<div dangerouslySetInnerHTML={{ __html: "x" }} />');
    const safe = parseFixture("src/d.tsx", "<div>{text}</div>");

    expect(checkNoRawHtmlInjection([badInner]).length).toBe(1);
    expect(checkNoRawHtmlInjection([badDoc]).length).toBe(1);
    expect(checkNoRawHtmlInjection([badJsx]).length).toBe(1);
    expect(checkNoRawHtmlInjection([safe])).toEqual([]);
  });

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

  it("rejects sinks reached by string, spread, reflection, aliasing, and newer HTML APIs", () => {
    for (const code of [
      "const raw = { dangerouslySetInnerHTML: { __html: s } }; const a = <p {...raw} />;",
      'createElement("p", { dangerouslySetInnerHTML: { __html: s } });',
      'el["innerHTML"] = s;',
      "el[`innerHTML`] = s;",
      'Reflect.set(el, "innerHTML", s);',
      "Object.assign(el, { innerHTML: s });",
      "const { insertAdjacentHTML } = el;",
      "el.setHTMLUnsafe(s);",
      "Document.parseHTMLUnsafe(s);",
      "range.createContextualFragment(s);",
      'new DOMParser().parseFromString(s, "text/html");',
      "const a = <iframe srcDoc={s} />;",
      'el.setAttribute("srcdoc", s);',
      'el.setAttribute("onclick", s);',
      "el.setAttribute(name, s);",
      'el.setAttributeNS(null, "onclick", s);',
      "el.setAttributeNS(null, name, s);",
      'document.execCommand("insertHTML", false, s);',
      "window.document.write(s);",
      'document["write"](s);',
      "document!.write(s);",
      "const { write } = document;",
      "el.ownerDocument.write(s);",
    ]) {
      const errs = checkNoRawHtmlInjection([parseFixture("src/widgets/x/ui/A.tsx", code)]);
      expect(errs.length, code).toBeGreaterThan(0);
    }
  });

  it("allows static attributes, copy command, and same-named locals", () => {
    const good = parseFixture(
      "src/widgets/x/ui/A.tsx",
      'el.setAttribute("readonly", ""); el.setAttributeNS(null, "href", "#a"); document.execCommand("copy"); const f = (document: Out) => document.write(s);',
    );
    expect(checkNoRawHtmlInjection([good])).toEqual([]);
  });
});
