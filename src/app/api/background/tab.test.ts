import { afterEach, describe, expect, it, vi } from "vitest";
import { clearActiveOverlayTab, toggleClipboardOnTab, triggerOcrOnTab } from "./tab";

describe("background tab injection and overlay tracking", () => {
  afterEach(() => {
    clearActiveOverlayTab(1);
    clearActiveOverlayTab(2);
    vi.unstubAllGlobals();
  });

  it("rejects non-injectable chrome:// URLs and injects on https:// tabs", async () => {
    const executeScript = vi.fn().mockResolvedValue(undefined);
    const sendMessage = vi.fn().mockResolvedValue({ ok: true, open: true });
    vi.stubGlobal("chrome", {
      scripting: { executeScript },
      tabs: { sendMessage },
    });

    await triggerOcrOnTab({ id: 1, url: "chrome://extensions" } as chrome.tabs.Tab);
    expect(executeScript).not.toHaveBeenCalled();

    await triggerOcrOnTab({ id: 1, url: "https://example.com" } as chrome.tabs.Tab);
    expect(executeScript).toHaveBeenCalledWith({ target: { tabId: 1 }, files: ["content.js"] });
    expect(sendMessage).toHaveBeenCalledWith(1, { type: "ocr:toggle" });

    // Switching to another tab closes the previous tab's overlay
    await triggerOcrOnTab({ id: 2, url: "https://example.org" } as chrome.tabs.Tab);
    expect(sendMessage).toHaveBeenCalledWith(1, { type: "ocr:close" });
    expect(sendMessage).toHaveBeenCalledWith(2, { type: "ocr:toggle" });

    // Clearing active overlay tab prevents redundant ocr:close
    sendMessage.mockClear();
    clearActiveOverlayTab(2);
    await triggerOcrOnTab({ id: 1, url: "https://example.com" } as chrome.tabs.Tab);
    expect(sendMessage).not.toHaveBeenCalledWith(2, { type: "ocr:close" });
  });

  it("toggles clipboard on injectable tabs and swallows script injection errors", async () => {
    const executeScript = vi.fn().mockResolvedValue(undefined);
    const sendMessage = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("chrome", {
      scripting: { executeScript },
      tabs: { sendMessage },
    });

    await toggleClipboardOnTab({ id: 1, url: "file:///tmp/doc.html" } as chrome.tabs.Tab);
    expect(sendMessage).toHaveBeenCalledWith(1, { type: "clipboard:toggle" });

    executeScript.mockRejectedValueOnce(new Error("Cannot access contents of url"));
    sendMessage.mockClear();
    await toggleClipboardOnTab({ id: 1, url: "https://blocked.example" } as chrome.tabs.Tab);
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
