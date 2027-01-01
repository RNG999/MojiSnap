import * as fc from "fast-check";
import { expect, it } from "vitest";
import { startProgram } from "../../../shared/api";
import { clampRatio, just, noCmd, nothing, type ToastItem } from "../../../shared/model";
import type { ToastMsg } from "../model/msg";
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

/** The messages a view sends when every handler it drew fires once. */
function messagesSent(items: readonly ToastItem[]): readonly ToastMsg[] {
  const program = startProgram<readonly ToastMsg[], ToastMsg, never>({
    init: noCmd([]),
    update: (sent, msg) => noCmd([...sent, msg]),
    run: () => undefined,
  });
  fireAll(ToastStack({ shown: { items, hidden: false }, dispatch: program.dispatch }));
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

function msgsOnClick(item: ToastItem): readonly ToastMsg[] {
  if (item.kind === "ok") {
    return [{ kind: "ClickOk", id: item.id }];
  }
  return item.kind === "progress" && item.cancellable ? [{ kind: "CancelJob", id: item.id }] : [];
}

it("sends one message of its own for each toast that takes a click, and nothing else", async () => {
  await fc.assert(
    fc.property(fc.array(arbToast), (items) => {
      expect(messagesSent(items)).toEqual(items.flatMap(msgsOnClick));
    }),
  );
});
