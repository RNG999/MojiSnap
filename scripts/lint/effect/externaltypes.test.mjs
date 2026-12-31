import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkExternalTypes } from "./externaltypes.mjs";

const MODEL = "src/entities/x/model/a.ts";
const errorsIn = (code, rel = MODEL) => checkExternalTypes([parseModule(rel, code)]);

describe("effect/externaltypes.mjs", () => {
  it("forbids a pure layer to name a type src does not define, wherever it is written", () => {
    for (const [code, name] of [
      ["export const f = (el: HTMLElement) => el.id;", '"HTMLElement"'],
      ["export function f(): Promise<number> { return g(); }", '"Promise"'],
      ["export interface Env { readonly doc: Document }", '"Document"'],
      ["export interface Env extends EventTarget { readonly id: string }", '"EventTarget"'],
      ["export type Tabs = readonly chrome.tabs.Tab[];", '"chrome.tabs.Tab"'],
      ["export type Box<T> = { readonly value: T; readonly node: Node };", '"Node"'],
      [
        'import type { MouseEvent } from "react"; export type E = MouseEvent;',
        '"react:MouseEvent"',
      ],
      [
        'import type * as React from "react"; export type E = React.MouseEvent;',
        '"react:React.MouseEvent"',
      ],
      ['export type E = import("react").MouseEvent;', '"import()"'],
      ["const x = y as unknown as Window;", '"Window"'],
    ]) {
      const errors = errorsIn(code);
      expect(errors, code).toEqual([expect.stringContaining(`type ${name}`)]);
    }
  });

  it("follows a src type to its definition, through other files", () => {
    const errors = checkExternalTypes([
      parseModule(MODEL, 'import type { Env } from "./b"; export const f = (env: Env) => env;'),
      parseModule("src/entities/x/model/b.ts", 'export * from "../api/c";'),
      parseModule(
        "src/entities/x/api/c.ts",
        "export interface Env { readonly inner: Inner } interface Inner { readonly el: HTMLElement }",
      ),
    ]);
    expect(errors).toEqual([
      expect.stringContaining('type "HTMLElement" (reached through Env -> Inner)'),
    ]);
  });

  it("accepts data types: those src defines, the listed ones and type parameters", () => {
    for (const code of [
      "interface Size { readonly w: number } export const f = (s: Size): Size => s;",
      "export type Pair<A, B> = readonly [A, B]; export const g = <T,>(x: T): Pair<T, T> => [x, x];",
      "export type Keys<T> = { readonly [K in keyof T]: K }; type El<T> = T extends readonly (infer U)[] ? U : never;",
      "export type Table = Readonly<Record<string, ReadonlyMap<string, Float32Array>>>;",
      'import type { ReactNode } from "react"; export type Slot = ReactNode;',
      "export const kinds = ['a', 'b'] as const; export type Same = typeof kinds;",
      "export type Run = (msg: string) => void;",
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });

  it("leaves the handler layers, which hold the capabilities, alone", () => {
    const code = "export const f = (el: HTMLElement): Promise<void> => g(el);";
    expect(errorsIn(code, "src/features/x/api/a.ts")).toEqual([]);
    expect(errorsIn(code, "src/app/entrypoints/x/index.ts")).toEqual([]);
  });
});
