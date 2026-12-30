import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkJsxProjection } from "./jsx.mjs";

function parseFixture(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program };
}

describe("checkJsxProjection", () => {
  it("forbids && / || / ?? conditional rendering inside JSX children and expressions", () => {
    const badAnd = parseFixture("src/widgets/x/A.tsx", "const v = <div>{ok && <span />}</div>;");
    const badOr = parseFixture("src/widgets/x/B.tsx", "const v = <div>{a || <span />}</div>;");
    const badNullish = parseFixture("src/widgets/x/C.tsx", "const v = <div>{a ?? <span />}</div>;");
    const badVarAnd = parseFixture("src/widgets/x/D.tsx", "const v = ok && <span />;");
    const badVarNullish = parseFixture("src/widgets/x/E.tsx", "const v = opt ?? <span />;");
    const badFragment = parseFixture(
      "src/widgets/x/F.tsx",
      "const v = <>{count && <span>{count}</span>}</>;",
    );

    expect(checkJsxProjection([badAnd]).length).toBe(1);
    expect(checkJsxProjection([badOr]).length).toBe(1);
    expect(checkJsxProjection([badNullish]).length).toBe(1);
    expect(checkJsxProjection([badVarAnd]).length).toBe(1);
    expect(checkJsxProjection([badVarNullish]).length).toBe(1);
    expect(checkJsxProjection([badFragment]).length).toBe(1);
  });

  it("forbids nested ternaries and empty-branch ternaries in JSX children and standalone expressions", () => {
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
    const badEmptyStr = parseFixture(
      "src/widgets/x/F.tsx",
      'const v = <div>{ok ? <span /> : ""}</div>;',
    );
    const badVoid = parseFixture(
      "src/widgets/x/G.tsx",
      "const v = <div>{ok ? <span /> : void 0}</div>;",
    );
    const badStandalone = parseFixture(
      "src/widgets/x/H.tsx",
      "const el = ok ? <span /> : undefined;",
    );

    expect(checkJsxProjection([badNestedAlt]).length).toBe(1);
    expect(checkJsxProjection([badNestedCons]).length).toBe(1);
    expect(checkJsxProjection([badUndefined]).length).toBe(1);
    expect(checkJsxProjection([badNull]).length).toBe(1);
    expect(checkJsxProjection([badFalse]).length).toBe(1);
    expect(checkJsxProjection([badEmptyStr]).length).toBe(1);
    expect(checkJsxProjection([badVoid]).length).toBe(1);
    expect(checkJsxProjection([badStandalone]).length).toBe(1);
  });

  it("allows two-branch ternary, text ternary, when, maybe, matchKind, and prop attribute ternaries", () => {
    const goodTwoBranch = parseFixture(
      "src/widgets/x/A.tsx",
      'const v = <div data-x={ok ? "true" : undefined}>{isCopied ? <Check /> : <Copy />}</div>;',
    );
    const goodTextTernary = parseFixture(
      "src/widgets/x/B.tsx",
      'const v = <button>{isSelected ? order : ""}</button>;',
    );
    const goodWhen = parseFixture(
      "src/widgets/x/C.tsx",
      "const v = <div hidden={a || b}>{when(ok, () => <span />)}</div>;",
    );
    const goodMatch = parseFixture(
      "src/widgets/x/D.tsx",
      "const v = <div>{matchKind(state, { a: () => <span />, b: () => undefined })}</div>;",
    );
    const goodMaybe = parseFixture(
      "src/widgets/x/E.tsx",
      "const v = <div>{maybe(undefined, (x) => <span>{x}</span>, opt)}</div>;",
    );
    const nonTsx = parseFixture("src/widgets/x/helper.ts", "export const ok = a && b;");

    expect(
      checkJsxProjection([goodTwoBranch, goodTextTernary, goodWhen, goodMatch, goodMaybe, nonTsx]),
    ).toEqual([]);
  });
});

describe("jsx projection", () => {
  it("treats an empty fragment as an empty branch", () => {
    const view = "src/widgets/x/ui/A.tsx";
    for (const code of [
      "const a = <div>{ok ? <b /> : <></>}</div>;",
      "const a = <div>{ok ? <>  </> : <b />}</div>;",
      "const a = ok ? <b /> : <></>;",
    ]) {
      expect(checkJsxProjection([parseFixture(view, code)]), code).toHaveLength(1);
    }
    const both = "const a = <div>{ok ? <b /> : <><i /></>}</div>;";
    expect(checkJsxProjection([parseFixture(view, both)])).toEqual([]);
  });
});
