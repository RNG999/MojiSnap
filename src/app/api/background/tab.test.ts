import { describe, expect, it } from "vitest";
import { just, nothing } from "../../../shared/model";
import { readActiveTab } from "./tab";

function withTabs(tabs: readonly { readonly id?: number; readonly url?: string }[]) {
  return { chrome: { tabs: { query: async () => tabs } } };
}

describe("readActiveTab", () => {
  it("reads the active tab, and nothing when there is none or it has no id", async () => {
    expect(await readActiveTab(withTabs([{ id: 4, url: "https://example.com" }]))).toEqual(
      just({ id: 4, url: just("https://example.com") }),
    );
    expect(await readActiveTab(withTabs([{ id: 4 }]))).toEqual(just({ id: 4, url: nothing() }));
    expect(await readActiveTab(withTabs([{}]))).toEqual(nothing());
    expect(await readActiveTab(withTabs([]))).toEqual(nothing());
  });
});
