import vm from "node:vm";
import { transformWithOxc } from "vite";

/**
 * The ways of scripts/lint/proofs/routes.json are run on a value that is data by its type and
 * has functions where the type does not say.
 */
const HIDERS = new Map([
  [
    "getter",
    (shot, mark) => Object.defineProperty(shot, "width", { get: () => mark(1), enumerable: true }),
  ],
  ["go", (shot, mark) => Object.assign(shot, { go: () => mark(1) })],
  ["toString", (shot, mark) => Object.assign(shot, { toString: () => mark("shot") })],
  ["toJSON", (shot, mark) => Object.assign(shot, { toJSON: () => mark(1) })],
  ["then", (shot, mark) => Reflect.set(shot, "then", (settle) => settle(mark(1)))],
]);

export const HIDDEN_BY_DEFAULT = ["getter", "go", "toString", "toJSON"];

/** A value with a `width`, hiding the named functions; each adds its name to `ran` when it runs. */
export function valueHiding(names, ran) {
  const shot = { width: 1 };
  for (const name of names) {
    HIDERS.get(name)(shot, (outcome) => {
      ran.push(name);
      return outcome;
    });
  }
  return shot;
}

/** Runs the way on the value, with its types erased. A way that fails has run what it ran. */
export async function runRoute({ setup = "", code }, shot) {
  const erased = await transformWithOxc(`(() => { ${setup}\n return (${code}); })()`, "route.ts");
  try {
    await vm.runInThisContext(erased.code)(shot);
  } catch {
    // What matters is which hidden functions ran before it failed.
  }
}
