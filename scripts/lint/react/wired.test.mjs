import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkWiredViews } from "./wired.mjs";

const PAGE = "src/pages/x/ui/App.tsx";
const inPage = (jsx, rel = PAGE) =>
  checkWiredViews([
    parseModule(rel, `const App = ({ dispatch, wire, other, scene, model }) => ${jsx};`),
  ]);
const RELAY = "relayDispatch(dispatch, (own) => wire.send(scene, own))";

describe("react/wired.mjs", () => {
  it("lets a view's own dispatch be made only where one wire and one state both show and send", () => {
    for (const jsx of [
      `<A shown={other.show(scene)} dispatch={${RELAY}} />`,
      `<A shown={wire.show(model)} dispatch={${RELAY}} />`,
      `<A shown={wire.show({ ...scene, toasts: [] })} dispatch={${RELAY}} />`,
      `<A shown={wire.show(scene, 1)} dispatch={${RELAY}} />`,
      `<A shown={wire.draw(scene)} dispatch={${RELAY}} />`,
      `<A shown={wire["show"](scene)} dispatch={${RELAY}} />`,
      `<A shown={wire.show(scene)} extra={model.now} dispatch={${RELAY}} />`,
      `<A items={wire.show(scene).items} dispatch={${RELAY}} />`,
      `<A dispatch={${RELAY}} />`,
      "<A shown={wire.show(scene)} dispatch={relayDispatch(dispatch, (own) => wire.send(scene, other))} />",
      "<A shown={wire.show(scene)} dispatch={relayDispatch(dispatch, (own) => wire.send(scene, own, 1))} />",
      "<A shown={wire.show(scene)} dispatch={relayDispatch(dispatch, (own) => { run(); return wire.send(scene, own); })} />",
      "<A shown={wire.show(scene)} dispatch={relayDispatch(dispatch, (own, more) => wire.send(scene, own))} />",
      "<A shown={wire.show(scene)} dispatch={relayDispatch(dispatch, wire.send)} />",
      "<A shown={wire.show(scene)} dispatch={relayDispatch(other, (own) => wire.send(scene, own))} />",
      "<A shown={wire.show(scene)} dispatch={relayDispatch(dispatch, (own) => wire.send(scene, own), 1)} />",
      `<A shown={wire.show(scene)} send={${RELAY}} />`,
      `(() => { const relayed = ${RELAY}; return <A shown={wire.show(scene)} dispatch={relayed} />; })()`,
      `[${RELAY}]`,
    ]) {
      expect(inPage(jsx), jsx).toEqual([expect.stringContaining("is called only in the form")]);
    }
    for (const rel of [PAGE, "src/app/entrypoints/x/App.tsx", "src/shared/model/a.ts"]) {
      expect(inPage(RELAY, rel), rel).toHaveLength(1);
    }
    expect(inPage(`<A shown={wire.show(scene)} dispatch={${RELAY}} />`)).toEqual([]);
    expect(inPage("<A shown={wire.show(scene)} dispatch={dispatch} />")).toEqual([]);
  });

  it("lets a wire's send only wrap the view's message under a name", () => {
    const wire = (send) =>
      checkWiredViews([parseModule(PAGE, `export const w = { show: (s) => s, send: ${send} };`)]);
    for (const send of [
      '(_s, own) => ({ kind: "Close" })',
      '(_s, own) => ({ kind: "View", msg: other })',
      '(_s, own) => ({ kind: "View", msg: { ...own, id: 1 } })',
      '(_s, own) => ({ kind: "View", msg: own, more: 1 })',
      "(_s, own) => ({ kind: pick(own), msg: own })",
      '(s, own) => (s.open ? { kind: "View", msg: own } : { kind: "Other", msg: own })',
      '(_s, own) => { run(); return { kind: "View", msg: own }; }',
      '(_s, own) => matchKind(own, { Close: () => ({ kind: "CloseView" }) })',
      '(_s, own, more) => ({ kind: "View", msg: own })',
      '({ kind: "View", msg: own })',
      "wrap",
    ]) {
      expect(wire(send), send).toEqual([expect.stringContaining("only wraps the view's message")]);
    }
    expect(wire('(_s, own) => ({ kind: "View", msg: own })')).toEqual([]);
    expect(checkWiredViews([parseModule(PAGE, "export const a = { show: 1 };")])).toEqual([]);
  });
});
