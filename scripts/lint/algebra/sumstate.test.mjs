import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkSumStateModeling } from "./sumstate.mjs";

const errorsIn = (code) => checkSumStateModeling([parseModule("src/app/model/a.ts", code)]);

describe("algebra/sumstate.mjs", () => {
  it("reports a tag whose values are also sibling fields", () => {
    expect(
      errorsIn(
        'type Mode = "closed" | "overlay"; interface State { readonly mode: Mode; readonly overlay: { readonly open: boolean }; }',
      ),
    ).toEqual([expect.stringContaining('mixes tag "mode"')]);
  });

  it("reports two or more boolean fields, whatever they are called and wherever they sit", () => {
    for (const code of [
      "interface FetchState { readonly isLoading: boolean; readonly isError: boolean; }",
      "interface FetchState { readonly loading: boolean; readonly failed?: boolean; }",
      "type FetchState = { readonly loading: boolean; readonly failed: boolean };",
      'type FetchOp = { readonly kind: "a" } | { readonly kind: "b"; readonly x: boolean; readonly y: boolean };',
      "interface FetchSignature { readonly Fetch: { readonly in: { readonly x: boolean; readonly y: boolean }; readonly out: undefined }; }",
    ]) {
      expect(errorsIn(code), code).toEqual([expect.stringContaining("several boolean fields")]);
    }
  });

  it("accepts sums, a single boolean, the listed types and a signature whose operations each give a boolean", () => {
    for (const code of [
      'type State = { readonly kind: "closed" } | { readonly kind: "overlay"; readonly open: boolean };',
      "interface ClipCardProps { readonly isAtCursor: boolean; readonly isCopied: boolean; }",
      "interface XSignature { readonly Ask: { readonly in: Record<never, never>; readonly out: boolean }; readonly Tell: { readonly in: Record<never, never>; readonly out: boolean }; }",
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });
});
