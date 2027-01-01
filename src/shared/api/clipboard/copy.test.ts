import { describe, expect, it, vi } from "vitest";
import { copyOnPage, type ClipboardPage } from "./copy";

function pageWith(writeText: () => Promise<void>): ClipboardPage {
  return {
    navigator: { clipboard: { writeText } },
    window: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
    document: { execCopy: vi.fn(() => true) },
  };
}

const denied = async (): Promise<void> => {
  throw new Error("NotAllowedError");
};

describe("copyOnPage", () => {
  it("copies through the clipboard of the page when it allows it", async () => {
    const page = pageWith(async () => {});
    await expect(copyOnPage(page, "t")).resolves.toBe(true);
    expect(page.document.execCopy).not.toHaveBeenCalled();
  });

  it("tries execCopy next, and reports false when it put no text on the clipboard", async () => {
    const page = pageWith(denied);
    await expect(copyOnPage(page, "t")).resolves.toBe(false);
    expect(page.document.execCopy).toHaveBeenCalledTimes(1);
    expect(page.window.addEventListener).toHaveBeenCalledTimes(1);
    expect(page.window.removeEventListener).toHaveBeenCalledTimes(1);
  });
});
