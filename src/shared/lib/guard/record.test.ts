import { describe, expect, it } from "vitest";
import { isPlainRecord, isRecord } from "./record";

describe("isRecord", () => {
  it("accepts non-null plain objects and rejects primitives", () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord({})).toBe(true);
    expect(isRecord("str")).toBe(false);
    expect(isRecord(42)).toBe(false);
    expect(isRecord(undefined)).toBe(false);
  });
});

/** The named groups of a match are a record with no prototype. */
const WITHOUT_PROTOTYPE = /(?<a>1)/u.exec("1")?.groups;

describe("isPlainRecord", () => {
  it("accepts records made by a literal or without a prototype, and nothing else", () => {
    class Shot {
      readonly width = 1;
    }
    expect(isPlainRecord({ a: 1 })).toBe(true);
    const parsed: unknown = JSON.parse('{"a":1}');
    expect(isPlainRecord(parsed)).toBe(true);
    expect(isPlainRecord(WITHOUT_PROTOTYPE)).toBe(true);
    for (const value of [[], new Shot(), new Map(), new Date(0), () => 1, "a", undefined]) {
      expect(isPlainRecord(value)).toBe(false);
    }
  });
});
