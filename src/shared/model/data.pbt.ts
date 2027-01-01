import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { copyAsData } from "./data";
import { just } from "./maybe";

const NULL: unknown = JSON.parse("null");
const primitive = fc.oneof(
  fc.string(),
  fc.double(),
  fc.boolean(),
  fc.bigInt(),
  fc.constant(undefined),
  fc.constant(NULL),
);
const data = fc.letrec<{ readonly value: unknown }>((tie) => ({
  value: fc.oneof(
    { depthSize: "small" },
    primitive,
    fc.array(tie("value")),
    fc.dictionary(fc.string(), tie("value")),
  ),
})).value;

const notData = fc.oneof(
  fc.constant(() => 1),
  fc.constant(new Date(0)),
  fc.constant(new Map()),
  fc.constant({ toString: () => "s" }),
  fc.constant({ toJSON: () => 1 }),
);
const mixed = fc.letrec<{ readonly value: unknown }>((tie) => ({
  value: fc.oneof(
    { depthSize: "small" },
    primitive,
    notData,
    fc.array(tie("value")),
    fc.dictionary(fc.string(), tie("value")),
  ),
})).value;

/** Written apart from copyAsData: whether a value is primitives, arrays and plain records alone. */
function holdsDataAlone(value: unknown): boolean {
  if (typeof value !== "object" || !value) {
    return typeof value !== "function";
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype && prototype !== Object.prototype && prototype !== Array.prototype) {
    return false;
  }
  return Reflect.ownKeys(value).every((key) => {
    const property = Object.getOwnPropertyDescriptor(value, key);
    const isLength = Array.isArray(value) && key === "length";
    return (
      isLength ||
      (typeof key === "string" && property !== undefined && "value" in property
        ? holdsDataAlone(property.value)
        : false)
    );
  });
}

describe("copyAsData (PBT)", () => {
  it("is the identity on data", async () => {
    await fc.assert(
      fc.property(data, (value) => {
        expect(copyAsData(value)).toEqual(just(value));
      }),
    );
  });

  it("answers with data alone, whatever it was given", async () => {
    await fc.assert(
      fc.property(mixed, (value) => {
        const copy = copyAsData(value);
        expect(copy.kind === "nothing" || holdsDataAlone(copy.value)).toBe(true);
      }),
    );
  });

  it("refuses exactly the values that hold something other than data", async () => {
    await fc.assert(
      fc.property(mixed, (value) => {
        expect(copyAsData(value).kind === "just").toBe(holdsDataAlone(value));
      }),
    );
  });
});
