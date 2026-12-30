import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkJsxProjection } from "./jsx.mjs";

function parseFixture(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program };
}

describe("checkJsxProjection", () => {
  it("forbids && / || conditional rendering inside JSX children and expressions", () => {
    const badAnd = parseFixture("src/widgets/x/A.tsx", "const v = <div>{ok && <span />}</div>;");
    const badOr = parseFixture("src/widgets/x/B.tsx", "const v = <div>{a || <span />}</div>;");
    const badVarAnd = parseFixture("src/widgets/x/C.tsx", "const v = ok && <span />;");
    const badFragment = parseFixture(
      "src/widgets/x/D.tsx",
      "const v = <>{count && <span>{count}</span>}</>;",
    );

    expect(checkJsxProjection([badAnd]).length).toBe(1);
    expect(checkJsxProjection([badOr]).length).toBe(1);
    expect(checkJsxProjection([badVarAnd]).length).toBe(1);
    expect(checkJsxProjection([badFragment]).length).toBe(1);
  });

  it("forbids nested ternaries and empty-branch ternaries (undefined/null/false) inside JSX children", () => {
    const badNestedAlt = parseFixture(
      "src/widgets/x/A.tsx",
      "const v = <div>{a ? <span /> : b ? <em /> : <b />}</div>;",
    );
    const badNestedCons = parseFixture(
      "src/widgets/x/B.tsx",
      "const v = <div>{a ? (b ? <span /> : <em />) : <b />}</div>;",
    );
    const badUndefined = parseFixture(
      "src/widgets/x/C.tsx",
      "const v = <div>{ok ? <span /> : undefined}</div>;",
    );
    const badNull = parseFixture(
      "src/widgets/x/D.tsx",
      "const v = <div>{ok ? <span /> : null}</div>;",
    );
    const badFalse = parseFixture(
      "src/widgets/x/E.tsx",
      "const v = <div>{ok ? false : <span />}</div>;",
    );

    expect(checkJsxProjection([badNestedAlt]).length).toBe(1);
    expect(checkJsxProjection([badNestedCons]).length).toBe(1);
    expect(checkJsxProjection([badUndefined]).length).toBe(1);
    expect(checkJsxProjection([badNull]).length).toBe(1);
    expect(checkJsxProjection([badFalse]).length).toBe(1);
  });

  it("allows two-branch ternary, when, maybe, matchKind, and prop attribute ternaries", () => {
    const goodTwoBranch = parseFixture(
      "src/widgets/x/A.tsx",
      'const v = <div data-x={ok ? "true" : undefined}>{isCopied ? <Check /> : <Copy />}</div>;',
    );
    const goodWhen = parseFixture(
      "src/widgets/x/B.tsx",
      "const v = <div hidden={a || b}>{when(ok, () => <span />)}</div>;",
    );
    const goodMatch = parseFixture(
      "src/widgets/x/C.tsx",
      "const v = <div>{matchKind(state, { a: () => <span />, b: () => undefined })}</div>;",
    );
    const goodMaybe = parseFixture(
      "src/widgets/x/D.tsx",
      "const v = <div>{maybe(undefined, (x) => <span>{x}</span>, opt)}</div>;",
    );
    const nonTsx = parseFixture("src/widgets/x/helper.ts", "export const ok = a && b;");

    expect(checkJsxProjection([goodTwoBranch, goodWhen, goodMatch, goodMaybe, nonTsx])).toEqual([]);
  });
});
