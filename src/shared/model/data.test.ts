import { describe, expect, it } from "vitest";
import { isArray } from "../lib/guard";
import { copyAsData } from "./data";
import { just, nothing } from "./maybe";

const NULL: unknown = JSON.parse("null");

describe("copyAsData", () => {
  it("copies primitives, arrays and plain records as they are", () => {
    const value = {
      text: "a",
      count: 1,
      big: 1n,
      mark: Symbol.for("s"),
      done: true,
      missing: undefined,
      empty: NULL,
      list: [1, ["x"], { ok: false }],
    };
    expect(copyAsData(value)).toEqual(just(value));
    const bare = copyAsData(/(?<a>1)/u.exec("1")?.groups);
    expect(bare.kind === "just" && Object.getPrototypeOf(bare.value)).toBe(Object.prototype);
  });

  it("builds the copy anew", () => {
    const inner = { n: 1 };
    const copy = copyAsData([inner]);
    expect(copy.kind === "just" && copy.value).not.toBe(inner);
    expect(copy.kind === "just" && isArray(copy.value) && copy.value[0]).not.toBe(inner);
  });

  it("refuses a value that holds something other than data", () => {
    class Shot {
      readonly width = 1;
    }
    for (const value of [
      () => 1,
      { go: () => 1 },
      [{ deep: [() => 1] }],
      { toString: () => "s" },
      { toJSON: () => 1 },
      new Shot(),
      new Map(),
      new Date(0),
      new Uint8Array(2),
      Promise.resolve(1),
    ]) {
      expect(copyAsData(value)).toEqual(nothing());
    }
  });

  it("reads a getter once and keeps what it returned", () => {
    const reads: string[] = [];
    const copy = copyAsData({
      get width() {
        reads.push("width");
        return 1;
      },
    });
    expect(copy).toEqual(just({ width: 1 }));
    expect(copy.kind === "just" && JSON.stringify(copy.value)).toBe('{"width":1}');
    expect(reads).toEqual(["width"]);
  });

  it("drops what an array carries beside its elements, and keeps its length", () => {
    const list: unknown[] = Array.from({ length: 3 });
    Object.assign(list, { 0: 1, 2: 3 });
    Object.assign(list, { go: () => 1 });
    expect(copyAsData(list)).toEqual(just([1, undefined, 3]));
  });

  it("copies through a proxy into a value that is not one", () => {
    const traps: string[] = [];
    const proxy = new Proxy(
      { width: 1 },
      {
        get(target, key, receiver) {
          traps.push(String(key));
          const read: unknown = Reflect.get(target, key, receiver);
          return read;
        },
      },
    );
    const copy = copyAsData(proxy);
    const before = traps.length;
    expect(copy).toEqual(just({ width: 1 }));
    expect(copy.kind === "just" && `${JSON.stringify(copy.value)}`).toBe('{"width":1}');
    expect(traps.length).toBe(before);
  });
});
