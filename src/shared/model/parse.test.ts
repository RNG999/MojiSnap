import { describe, expect, it } from "vitest";
import { isFiniteNumber, isString } from "../lib/guard";
import { isKinded, isRecordOf } from "./parse";

type Shape =
  | { readonly kind: "circle"; readonly radius: number }
  | { readonly kind: "label"; readonly text: string };

describe("parse guards", () => {
  it("isRecordOf requires every field to pass its guard", () => {
    const isPoint = isRecordOf<{ readonly x: number; readonly name: string }>({
      x: isFiniteNumber,
      name: isString,
    });
    expect(isPoint({ x: 1, name: "a" })).toBe(true);
    expect(isPoint({ x: 1, name: "a", extra: true })).toBe(true);
    for (const raw of [{ x: 1 }, { x: "1", name: "a" }, { name: "a" }, {}, undefined, "p", 1]) {
      expect(isPoint(raw), JSON.stringify(raw)).toBe(false);
    }
  });

  it("isKinded accepts exactly the variants of the union", () => {
    const isShape = isKinded<Shape>({
      circle: { radius: isFiniteNumber },
      label: { text: isString },
    });
    expect(isShape({ kind: "circle", radius: 1 })).toBe(true);
    expect(isShape({ kind: "label", text: "t" })).toBe(true);
    for (const raw of [
      { kind: "circle" },
      { kind: "circle", radius: "1" },
      { kind: "label", radius: 1 },
      { kind: "square" },
      { kind: "toString" },
      {},
      undefined,
    ]) {
      expect(isShape(raw), JSON.stringify(raw)).toBe(false);
    }
  });
});
