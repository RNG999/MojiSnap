import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkViewCallbacks } from "./callbacks.mjs";

const ENTRY = "src/app/entrypoints/x/App.tsx";
const VIEW = "src/widgets/x/ui/A.tsx";
const given = (jsx) =>
  checkViewCallbacks([parseModule(ENTRY, `const App = ({ dispatch, run }) => ${jsx};`)]);
const taken = (code, rel = VIEW) => checkViewCallbacks([parseModule(rel, code)]);

describe("react/callbacks.mjs", () => {
  it("lets an entry point give a view only callbacks that send one message", () => {
    for (const jsx of [
      "<A onClose={() => run()} />",
      "<A onClose={run} />",
      "<A onClose={dispatch} />",
      "<A onClose={() => { dispatch({ kind: 'Close' }); }} />",
      "<A onClose={() => (run(), dispatch({ kind: 'Close' }))} />",
      "<A onClose={() => dispatch({ kind: 'Close' }) || run()} />",
      "<A onClose={() => props.dispatch({ kind: 'Close' })} />",
      "<A onClose={() => dispatch(...messages)} />",
      "<A onClose={function () { return dispatch({ kind: 'Close' }); }} />",
      "<A onClose />",
      "<A {...handlers} />",
      "<button onClick={() => run()} />",
      "A({ onClose: run })",
    ]) {
      expect(given(jsx), jsx).toHaveLength(1);
    }
    for (const code of [
      "const App = ({ run }) => { const dispatch = run; return <A onClose={() => dispatch({})} />; };",
      "const App = (props) => { const { dispatch } = props; return <A onClose={() => dispatch({})} />; };",
      "let send; dispatch = run;",
      "function dispatch() {}",
    ]) {
      expect(checkViewCallbacks([parseModule(ENTRY, code)]), code).toEqual([
        expect.stringContaining("must stay the parameter"),
      ]);
    }
    for (const jsx of [
      "<A onClose={() => dispatch({ kind: 'Close' })} />",
      "<A onPick={(id) => dispatch({ kind: 'Pick', id: asId(id) })} title={title} open />",
    ]) {
      expect(given(jsx), jsx).toEqual([]);
    }
  });

  it("makes a view name every function it takes on*, however the type is written", () => {
    const viaFile = checkViewCallbacks([
      parseModule(VIEW, 'import type { Run } from "./types"; interface P { readonly run: Run }'),
      parseModule("src/widgets/x/ui/types.ts", "export type Run = { readonly go: () => void };"),
    ]);
    expect(viaFile).toEqual([expect.stringContaining('"run" holds a function')]);
    for (const code of [
      "interface P { readonly close: () => void }",
      "interface P { readonly close?: (() => void) | undefined }",
      "interface P { close(): void }",
      "interface P { readonly actions: { readonly close: () => void } }",
      "type Close = () => void; interface P { readonly close: Close }",
      "const A = ({ render }: { readonly render: () => string }) => render();",
    ]) {
      expect(taken(code).length, code).toBeGreaterThan(0);
    }
    for (const code of [
      "interface P { readonly onClose: () => void; readonly title: string; readonly item: Item }",
      "interface Item { readonly id: string } interface P { readonly items: readonly Item[] }",
    ]) {
      expect(taken(code), code).toEqual([]);
    }
  });

  it("checks only .tsx files", () => {
    expect(taken("interface P { readonly close: () => void }", "src/widgets/x/model/a.ts")).toEqual(
      [],
    );
  });
});
