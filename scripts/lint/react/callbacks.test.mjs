import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkViewCallbacks } from "./callbacks.mjs";

const ENTRY = "src/app/entrypoints/x/App.tsx";
const VIEW = "src/widgets/x/ui/A.tsx";
const given = (jsx) =>
  checkViewCallbacks([parseModule(ENTRY, `const App = ({ dispatch, run }) => ${jsx};`)]);
const inView = (body) =>
  taken(
    `import { LABELS } from "./labels"; const A = ({ dispatch, onPick, item }) => { ${body} };`,
  );
const taken = (code, rel = VIEW) => checkViewCallbacks([parseModule(rel, code)]);

describe("react/callbacks.mjs", () => {
  it("lets an entry point give a view only messages and functions that build one", () => {
    for (const jsx of [
      "<A onClose={() => run()} />",
      "<A onClose={() => ({ kind: 'Close', ...run() }.x)} />",
      "<A onClose={() => { run(); return { kind: 'Close' }; }} />",
      "<A onClose={run} />",
      "<A onClose={dispatch} />",
      "<A onClose={() => { dispatch({ kind: 'Close' }); }} />",
      "<A onClose={() => (run(), dispatch({ kind: 'Close' }))} />",
      "<A onClose={() => dispatch({ kind: 'Close' }) || run()} />",
      "<A onClose={() => dispatch({ kind: 'Close' })} />",
      "<A onClose={() => ({ kind: 'Close', sent: dispatch({ kind: 'Other' }) })} />",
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
      "const App = ({ run }) => { const dispatch = run; return <A dispatch={dispatch} />; };",
      "const App = (props) => { const { dispatch } = props; return <A dispatch={dispatch} />; };",
      "let send; dispatch = run;",
      "function dispatch() {}",
    ]) {
      expect(checkViewCallbacks([parseModule(ENTRY, code)]), code).toEqual([
        expect.stringContaining("must stay the parameter"),
      ]);
    }
    for (const jsx of [
      "<A onPick={(id) => ({ kind: 'Pick', id: asId(id) })} title={title} open />",
      "<A dispatch={dispatch} onClose={{ kind: 'Close' }} onPick={(id) => ({ kind: 'Pick', id })} />",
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
      "interface P<Msg> { readonly send: Dispatch<Msg> }",
      "interface P { readonly dispatch: (msg: string) => void }",
      "interface P { readonly actions: { readonly close: () => void } }",
      "type Close = () => void; interface P { readonly close: Close }",
      "const A = ({ render }: { readonly render: () => string }) => render();",
    ]) {
      expect(taken(code).length, code).toBeGreaterThan(0);
    }
    for (const code of [
      "interface P<Msg> { readonly dispatch: Dispatch<Msg>; readonly onClose: Msg }",
      "interface Item { readonly id: string } interface P { readonly items: readonly Item[] }",
    ]) {
      expect(taken(code), code).toEqual([]);
    }
  });

  it("lets only the parts under shared take a callback; a view above takes dispatch", () => {
    const code = "interface P { readonly onClose: () => void; readonly title: string }";
    expect(taken(code, "src/shared/ui/components/A.tsx")).toEqual([]);
    expect(taken("interface P { readonly close: () => void }", "src/shared/ui/A.tsx")).toEqual([
      expect.stringContaining("name a view's callbacks on*"),
    ]);
    for (const rel of [VIEW, "src/pages/x/ui/A.tsx", "src/features/x/ui/A.tsx"]) {
      expect(taken(code, rel), rel).toEqual([expect.stringContaining("a view takes dispatch")]);
    }
  });

  it("forbids a type predicate that names Dispatch, in any file", () => {
    for (const code of [
      "const isDispatch = (x: unknown): x is Dispatch<M> => true;",
      "function assertDispatch(x: unknown): asserts x is Dispatch<M> {}",
      "const isPair = (x: unknown): x is readonly [Dispatch<M>, string] => true;",
    ]) {
      expect(taken(code, "src/shared/model/a.ts"), code).toEqual([
        expect.stringContaining("must not name Dispatch"),
      ]);
    }
    expect(
      taken("const isId = (x: unknown): x is string => true;", "src/shared/model/a.ts"),
    ).toEqual([]);
  });

  it("lets a view use what it was handed only while an event is handled", () => {
    for (const body of [
      "dispatch(onPick(item)); return <div />;",
      "const send = dispatch; return <div onClick={() => send(onPick(item))} />;",
      "return <B run={dispatch} />;",
      "helper(dispatch); return <div />;",
      "return <div title={(dispatch(onPick(item)), 'x')} />;",
      "return <div ref={() => dispatch(onPick(item))} />;",
      "return <div>{(() => dispatch(onPick(item)))()}</div>;",
      "return <div onClick={(() => { dispatch(onPick(item)); })()} />;",
      "const handle = () => dispatch(onPick(item)); return <div onClick={handle} />;",
      "onPick(item); return <div />;",
      "return <div {...item} />;",
    ]) {
      expect(inView(body).length, body).toBeGreaterThan(0);
    }
    for (const code of [
      "const A = (props) => { props.dispatch(props.onPick(1)); return <div />; };",
      "const A = (props) => <div onClick={() => props.dispatch(props.onPick(1))} />;",
      "const A = ({ dispatch: send, onPick }) => <div onClick={() => send(onPick(1))} />;",
      'const A = (props) => { props["dispatch"](1); return <div />; };',
      "const A = (props) => { const k = 'dis' + 'patch'; props[k](1); return <div />; };",
      "const A = (props) => { Object.values(props).forEach((f) => f(1)); return <div />; };",
      "const A = ({ item, ...rest }) => { helper(rest); return <div />; };",
      "const A = (props) => <B {...props} />;",
    ]) {
      expect(taken(code).length, code).toBeGreaterThan(0);
    }
    for (const body of [
      "return <div onClick={() => dispatch(onPick(item))} />;",
      "return <div onClick={(e) => { e.stopPropagation(); [1].forEach(() => dispatch(onPick(item))); }} />;",
      "return <B dispatch={dispatch} onPick={onPick} />;",
      "return helper({ dispatch, onPick });",
      "return <div title={LABELS[item.kind]} />;",
      "return <B onPick={(id) => onPick(id)} />;",
    ]) {
      expect(inView(body), body).toEqual([]);
    }
    for (const code of [
      "const A = ({ dispatch }) => <B dispatch={relayDispatch(dispatch, (own) => own)} />;",
      "const relayDispatch = (d) => d(1); const A = ({ dispatch }) => <B dispatch={relayDispatch(dispatch)} />;",
      "import { relayDispatch } from 'm'; const A = ({ dispatch }) => { const d = relayDispatch(dispatch, f); return <B dispatch={d} />; };",
      "import { relayDispatch } from 'm'; const A = ({ dispatch }) => <B send={relayDispatch(dispatch, f)} />;",
      "import { run as relayDispatch } from 'm'; const A = ({ dispatch }) => <B dispatch={relayDispatch(dispatch, f)} />;",
    ]) {
      expect(taken(code).length, code).toBeGreaterThan(0);
    }
    for (const code of [
      "import { relayDispatch } from 'm'; const A = ({ dispatch, wire, model }) => <B dispatch={relayDispatch(dispatch, (own) => wire.send(model, own))} />;",
      "const A = ({ dispatch }: { readonly dispatch: Dispatch<M> }) => <B dispatch={dispatch} />;",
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
