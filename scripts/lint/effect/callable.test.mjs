import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkCallableDiscovery } from "./callable.mjs";

const MODEL = "src/entities/x/model/a.ts";
const errorsIn = (code, rel = MODEL) => checkCallableDiscovery([parseModule(rel, code)]);

describe("effect/callable.mjs", () => {
  it("forbids a pure layer to ask whether a value is a function", () => {
    for (const code of [
      'export const f = (x: unknown) => typeof x === "function";',
      'export const f = (x: unknown) => "function" == typeof x;',
      'export const f = (x: unknown) => typeof x !== "function";',
      "export const f = (x: unknown) => (typeof x) === `function`;",
      'export const f = (x: { go?: unknown }) => { if (typeof x.go != "function") { return; } };',
      'export function f(x: unknown) { switch (typeof x) { case "function": return 1; default: return 0; } }',
      'export const f = (x: unknown) => { const callable = typeof x === "function"; return callable; };',
    ]) {
      expect(errorsIn(code), code).toEqual([
        expect.stringContaining("must not ask whether a value is a function"),
      ]);
    }
  });

  it("forbids a pure layer to declare a type predicate for a callable type", () => {
    for (const code of [
      "export function f(x: unknown): x is () => void { return true; }",
      "export const f = (x: unknown): x is new () => object => true;",
      "export function f(x: unknown): x is Function { return true; }",
      "export function f(x: unknown): x is { readonly go: () => void } { return true; }",
      "export function f(x: unknown): x is { (): void } { return true; }",
      "export function f(x: unknown): asserts x is () => void {}",
      "type Go = () => void; export function f(x: unknown): x is Go { return true; }",
      "interface Box { readonly go: Go } type Go = () => void; export function f(x: unknown): x is Box { return true; }",
      "export const f: (x: unknown) => x is () => void = () => true;",
    ]) {
      expect(errorsIn(code), code).toEqual([
        expect.stringContaining("must not declare a type predicate for a callable type"),
      ]);
    }
  });

  it("follows a named type into another file", () => {
    expect(
      checkCallableDiscovery([
        parseModule(
          MODEL,
          'import type { Go } from "./b"; export function f(x: unknown): x is Go { return true; }',
        ),
        parseModule("src/entities/x/model/b.ts", "export type Go = () => void;"),
      ]),
    ).toHaveLength(1);
  });

  it("allows other questions and predicates for data", () => {
    for (const code of [
      'export const f = (x: unknown) => typeof x === "string";',
      'export const f = (x: unknown): x is string => typeof x === "string";',
      "interface Size { readonly width: number } export function f(x: unknown): x is Size { return true; }",
      "type Tree = { readonly kids: readonly Tree[] }; export function f(x: unknown): x is Tree { return true; }",
      'export const f = (x: string) => x === "function";',
      'export function f(x: unknown) { switch (typeof x) { case "string": return 1; default: return 0; } }',
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });

  it("leaves the handler layers alone", () => {
    const code = 'export const f = (x: unknown) => typeof x === "function";';
    expect(errorsIn(code, "src/features/x/api/a.ts")).toEqual([]);
    expect(errorsIn(code, "src/app/entrypoints/x/index.ts")).toEqual([]);
  });

  it("forbids a pure layer to give a callable type as a type argument of a call", () => {
    for (const code of [
      "declare function lie<T>(x: unknown): T; export const f = (x: unknown) => lie<() => void>(x);",
      "type Go = () => void; declare function lie<T>(x: unknown): T; export const f = (x: unknown) => lie<Go>(x);",
      "declare function lie<T>(x: unknown): T; export const f = (x: unknown) => lie<{ readonly go: () => void }>(x);",
      "declare const Box: new <T>(x: unknown) => T; export const f = (x: unknown) => new Box<() => void>(x);",
      "declare function tag<T>(s: TemplateStringsArray): T; export const f = () => tag<() => void>``;",
    ]) {
      expect(errorsIn(code), code).toEqual([
        expect.stringContaining("must not give a callable type as a type argument"),
      ]);
    }
    expect(
      errorsIn(
        "declare function pick<T>(x: unknown): T; export const f = (x: unknown) => pick<string>(x);",
      ),
    ).toEqual([]);
  });

  it("forbids a type predicate for a type parameter that a function type could stand for", () => {
    for (const code of [
      "export const f = <T,>(x: unknown, _like: T): x is T => true;",
      "export function f<T>(x: unknown, _like: T): x is T { return true; }",
      "export function f<T extends object>(x: unknown, _like: T): x is T { return true; }",
      "export function f<T>(x: unknown, _like: T): x is readonly T[] { return true; }",
      "export type Lie = <T>(x: unknown, like: T) => x is T;",
      "export type Guards<R> = { readonly [K in keyof R]: (x: unknown) => x is R[K] };",
    ]) {
      expect(errorsIn(code), code).toEqual([
        expect.stringContaining("type predicate for a type parameter"),
      ]);
    }
    for (const code of [
      "export function f<const T extends string>(x: unknown, y: T): x is T { return x === y; }",
      'export function f<T extends number | "a">(x: unknown, y: T): x is T { return x === y; }',
      "export function f<K extends string>(x: unknown, _keys: readonly K[]): x is { readonly [P in K]: number } { return true; }",
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });

  it("forbids the way to a function that every value has", () => {
    for (const [code, what] of [
      ['export const f = (x: object) => x.constructor.constructor("return 1")();', "constructor"],
      ['export const f = (x: object) => x["constructor"];', "constructor"],
      ["export const f = ({ constructor }: object) => constructor;", "constructor"],
      ["export const f = ({ constructor: made }: object) => made;", "constructor"],
    ]) {
      expect(errorsIn(code), code).toEqual([expect.stringContaining(`must not use ${what};`)]);
    }
  });

  it("forbids the functions of Object and Array that are typed as any", () => {
    for (const name of [
      "assign",
      "create",
      "defineProperties",
      "defineProperty",
      "getOwnPropertyDescriptor",
      "getOwnPropertyDescriptors",
      "getPrototypeOf",
      "setPrototypeOf",
    ]) {
      const code = `export const f = (x: object) => Object.${name}(x);`;
      expect(errorsIn(code), code).toEqual([
        expect.stringContaining(`must not use Object.${name};`),
      ]);
    }
    expect(errorsIn("export const f = (x: unknown) => Array.isArray(x);")).toEqual([
      expect.stringContaining("must not use Array.isArray;"),
    ]);
    expect(errorsIn("export const f = (x: object) => Object.keys(x);")).toEqual([]);
    expect(errorsIn("export const f = (x: { create: number }) => x.create;")).toEqual([]);
  });

  it("forbids method signatures and classes, whose parameters are compared loosely", () => {
    for (const code of [
      "export interface Sink { take(x: unknown): void }",
      "export type Sink = { take(x: unknown): void };",
      "export class Sink { take(x: unknown): void {} }",
      "export const Sink = class { take(x: unknown): void {} };",
    ]) {
      expect(errorsIn(code), code).toEqual([
        expect.stringContaining("must not declare a method signature or a class"),
      ]);
    }
    expect(errorsIn("export interface Sink { readonly take: (x: unknown) => void }")).toEqual([]);
    expect(errorsIn("export const sink = { take(x: unknown) { return x; } };")).toEqual([]);
  });

  it("forbids building a collection whose contents would be typed as any", () => {
    for (const code of [
      "export const f = () => new Map();",
      "export const f = () => new WeakMap();",
      "export const f = () => new Array(3);",
      "export const f = () => Array(3);",
    ]) {
      expect(errorsIn(code), code).toEqual([
        expect.stringContaining("without saying what it holds"),
      ]);
    }
    for (const code of [
      "export const f = () => new Map<string, number>();",
      'export const f = () => new Map([["a", 1]]);',
      "export const f = () => new Set();",
      "export const f = () => new Array<number>(3);",
      "export const f = () => Array.from([1]);",
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });
});
