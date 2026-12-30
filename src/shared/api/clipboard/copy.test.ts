import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./copy";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubPage(options: { readonly writeText: () => Promise<void>; readonly legacy: boolean }) {
  vi.stubGlobal("navigator", { clipboard: { writeText: options.writeText } });
  vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("document", { execCommand: vi.fn(() => options.legacy) });
}

const denied = async (): Promise<void> => {
  throw new Error("NotAllowedError");
};

const broken = async (): Promise<boolean> => {
  throw new Error("Extension context invalidated");
};

describe("copyText", () => {
  it("does not use the fallback when the page can copy", async () => {
    stubPage({ writeText: async () => {}, legacy: false });
    const fallback = vi.fn(async () => false);
    await expect(copyText("t", fallback)).resolves.toBe(true);
    expect(fallback).not.toHaveBeenCalled();
  });

  it("uses the fallback when the page cannot copy, and reports that answer", async () => {
    stubPage({ writeText: denied, legacy: false });
    const fallback = vi.fn(async () => true);
    await expect(copyText("t", fallback)).resolves.toBe(true);
    expect(fallback).toHaveBeenCalledWith("t");
    await expect(copyText("t", async () => false)).resolves.toBe(false);
  });

  it("reports failure when the fallback throws", async () => {
    stubPage({ writeText: denied, legacy: false });
    await expect(copyText("t", broken)).resolves.toBe(false);
  });
});
