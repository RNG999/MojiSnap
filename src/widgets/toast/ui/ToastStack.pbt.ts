import * as fc from "fast-check";
import { expect, it } from "vitest";
import { startProgram } from "../../../shared/api/tea";
import { clampRatio, just, noCmd, nothing, type ToastItem } from "../../../shared/model";
import { ToastStack } from "./ToastStack";

interface Tree {
  readonly type: unknown;
  readonly props: Readonly<Record<string, unknown>>;
}

function isTree(node: unknown): node is Tree {
  return typeof node === "object" && node !== null && "type" in node && "props" in node;
}

const CLICK = { stopPropagation: () => undefined, preventDefault: () => undefined };

/** Fires every handler the drawn tree holds, in the order it is drawn. */
function fireAll(node: unknown): void {
  if (Array.isArray(node)) {
    node.forEach(fireAll);
    return;
  }
  if (!isTree(node)) {
    return;
  }
  if (typeof node.type === "function") {
    fireAll(node.type(node.props));
    return;
  }
  for (const [name, value] of Object.entries(node.props)) {
    if (name.startsWith("on") && typeof value === "function") {
      value(CLICK);
    }
  }
  fireAll(node.props["children"]);
}

/** The messages a view sends when every handler fires once, given the messages it is handed. */
function messagesSent<Msg>(
  items: readonly ToastItem[],
  onCancel: (id: string) => Msg,
  onClickOk: (id: string) => Msg,
): readonly Msg[] {
  const program = startProgram<readonly Msg[], Msg, never>({
    init: noCmd([]),
    update: (sent, msg) => noCmd([...sent, msg]),
    run: () => undefined,
  });
  fireAll(ToastStack({ items, hidden: false, dispatch: program.dispatch, onCancel, onClickOk }));
  return program.getState();
}

const arbBase = fc.record({ id: fc.string(), message: fc.string(), leaving: fc.boolean() });
const arbMeta = fc
  .option(fc.string(), { nil: undefined })
  .map((text) => (text === undefined ? nothing<string>() : just(text)));
const arbToast: fc.Arbitrary<ToastItem> = fc.oneof(
  fc
    .record({ base: arbBase, progress: fc.double({ min: 0, max: 1 }), meta: arbMeta })
    .chain(({ base, progress, meta }) =>
      fc.boolean().map((cancellable) => ({
        ...base,
        kind: "progress" as const,
        progress: clampRatio(progress),
        meta,
        cancellable,
      })),
    ),
  fc.record({ base: arbBase, meta: arbMeta }).map(({ base, meta }) => ({
    ...base,
    kind: "ok" as const,
    meta,
  })),
  arbBase.map((base) => ({ ...base, kind: "cancel" as const })),
  arbBase.map((base) => ({ ...base, kind: "error" as const })),
);

type Own = { readonly kind: "cancel" | "ok"; readonly id: string };
const cancel = (id: string): Own => ({ kind: "cancel", id });
const clickOk = (id: string): Own => ({ kind: "ok", id });

it("sends exactly the messages it is handed: mapping them first or after gives the same", async () => {
  await fc.assert(
    fc.property(fc.array(arbToast), fc.string(), (items, tag) => {
      const wrap = (msg: Own) => ({ tag, msg });
      const mappedFirst = messagesSent(
        items,
        (id) => wrap(cancel(id)),
        (id) => wrap(clickOk(id)),
      );
      expect(mappedFirst).toEqual(messagesSent(items, cancel, clickOk).map(wrap));
    }),
  );
});

it("sends something to map: a cancellable job and a finished one each answer a click", () => {
  const base = { message: "m", leaving: false };
  const items: readonly ToastItem[] = [
    {
      ...base,
      id: "a",
      kind: "progress",
      progress: clampRatio(0.5),
      meta: nothing(),
      cancellable: true,
    },
    { ...base, id: "b", kind: "ok", meta: nothing() },
  ];
  expect(messagesSent(items, cancel, clickOk)).toEqual([cancel("a"), clickOk("b")]);
});
