import { describe, expect, it, vi } from "vitest";
import { copyText, type ClipboardPage } from "./copy";

function pageWith(options: {
  readonly writeText: () => Promise<void>;
  readonly legacy: boolean;
}): ClipboardPage {
  return {
    navigator: { clipboard: { writeText: options.writeText } },
    window: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
    document: { execCopy: vi.fn(() => options.legacy) },
  };
}

const denied = async (): Promise<void> => {
  throw new Error("NotAllowedError");
};

const broken = async (): Promise<boolean> => {
  throw new Error("Extension context invalidated");
};

describe("copyText", () => {
  it("does not use the fallback when the page can copy", async () => {
    const page = pageWith({ writeText: async () => {}, legacy: false });
    const fallback = vi.fn(async () => false);
    await expect(copyText(page, "t", fallback)).resolves.toBe(true);
    expect(fallback).not.toHaveBeenCalled();
  });

  it("uses the fallback when the page cannot copy, and reports that answer", async () => {
    const page = pageWith({ writeText: denied, legacy: false });
    const fallback = vi.fn(async () => true);
    await expect(copyText(page, "t", fallback)).resolves.toBe(true);
    expect(fallback).toHaveBeenCalledWith("t");
    await expect(copyText(page, "t", async () => false)).resolves.toBe(false);
  });

  it("reports failure when the fallback throws", async () => {
    const page = pageWith({ writeText: denied, legacy: false });
    await expect(copyText(page, "t", broken)).resolves.toBe(false);
  });
});
