import { jobCallNo, receivedMsg, contentToBackground } from "../../../entities/messaging";
import { assert, describe, expect, it } from "vitest";
import { interpret } from "../../../shared/api";
import {
  asJobId,
  just,
  nothing,
  toNonEmptyText,
  isNonEmptyRect,
  type NonEmptyRect,
  type Rect,
} from "../../../shared/model";
import { backgroundPerform } from "../../model/background/signature";
import { backgroundCmdProgram } from "../../model/background/program";
import { acceptCall } from "../calls";
import { backgroundHandlers, type BackgroundEnv } from "./interpreter";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

function withArea(rect: Rect): NonEmptyRect {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return rect;
}

type Chrome = BackgroundEnv["chrome"];

function envWith(parts: {
  readonly local?: Chrome["storage"]["local"];
  readonly captureVisibleTab?: Chrome["tabs"]["captureVisibleTab"];
  readonly getContexts?: Chrome["runtime"]["getContexts"];
  readonly sendMessage?: Chrome["runtime"]["sendMessage"];
}): BackgroundEnv {
  return {
    chrome: {
      runtime: {
        id: "ext",
        sendMessage: parts.sendMessage ?? (async () => undefined),
        getURL: (file) => `chrome-extension://id/${file}`,
        getContexts: parts.getContexts ?? (async () => []),
      },
      storage: {
        local: parts.local ?? { get: async () => ({}), set: async () => {} },
        session: { set: async () => {} },
      },
      tabs: {
        captureVisibleTab: parts.captureVisibleTab ?? (async () => "data:image/png;base64,AA=="),
        sendMessage: async () => ({ ok: true }),
        query: async () => [],
      },
      scripting: { executeScript: async () => undefined },
      offscreen: { createDocument: async () => {} },
    },
    crypto: { randomUUID: () => "clip-1" },
    Date: { now: () => 0 },
    Math: { random: () => 0 },
    state: { clipWrites: Promise.resolve(), creatingOffscreen: nothing() },
    pendingCalls: new Map(),
  };
}

describe("background commands on the real handlers", () => {
  it("awaits appendClip storage write before invoking ReplyCapture callback", async () => {
    const order: string[] = [];
    const env = envWith({
      local: {
        get: async () => ({}),
        set: async () => {
          order.push("storage.set");
        },
      },
    });
    const jobId = asJobId("job-order");
    const done = new Promise<void>((resolve) => {
      const reply = (): void => {
        order.push("reply");
        resolve();
      };
      acceptCall(env, jobCallNo(jobId), reply, () => undefined);
    });

    const nonEmpty = toNonEmptyText("認識テキスト");
    expect(nonEmpty.kind).toBe("just");
    if (nonEmpty.kind === "just") {
      await interpret(
        backgroundCmdProgram({
          kind: "ReplyCapture",
          jobId,
          response: { kind: "recognized", text: "認識テキスト", copied: true, thumb: nothing() },
          clip: just({ text: nonEmpty.value, thumb: nothing() }),
        }),
        backgroundHandlers,
        env,
      );
    }

    await done;
    expect(order).toEqual(["storage.set", "reply"]);
  });

  it("dispatches CaptureFailed when captureVisibleTab rejects", async () => {
    const env = envWith({
      captureVisibleTab: async () => {
        throw new Error("capture denied");
      },
    });

    const jobId = asJobId("job-fail");
    const dispatched = await interpret(
      backgroundCmdProgram({
        kind: "RunCaptureFlow",
        jobId,
        tabId: 1,
        windowId: 1,
        rect: withArea({ x: 0, y: 0, width: 100, height: 50 }),
        scale: { kind: "viewport", size: { width: 800, height: 600 } },
        writingMode: "auto",
      }),
      backgroundHandlers,
      env,
    );

    expect(dispatched).toEqual(just({ kind: "CaptureFailed", jobId, error: "capture denied" }));
  });

  it("turns a missing or malformed offscreen response into an error response", async () => {
    for (const received of [undefined, { ok: true }, { kind: "recognized", text: "t" }]) {
      const env = envWith({
        getContexts: async () => [{ contextType: "OFFSCREEN_DOCUMENT" }],
        sendMessage: async () => received,
      });

      const jobId = asJobId("job-silent");
      const dispatched = await interpret(
        backgroundCmdProgram({
          kind: "RunCaptureFlow",
          jobId,
          tabId: 1,
          windowId: 1,
          rect: withArea({ x: 0, y: 0, width: 100, height: 50 }),
          scale: { kind: "viewport", size: { width: 800, height: 600 } },
          writingMode: "auto",
        }),
        backgroundHandlers,
        env,
      );

      expect(dispatched).toEqual(
        just({
          kind: "CaptureCompleted",
          jobId,
          response: { kind: "error", error: "OCR処理から応答がありません" },
        }),
      );
    }
  });

  it("injects content.js and gives false when the page refuses it", async () => {
    const injected: unknown[] = [];
    const base = envWith({});
    const scripted = (executeScript: Chrome["scripting"]["executeScript"]): BackgroundEnv => ({
      ...base,
      chrome: { ...base.chrome, scripting: { executeScript } },
    });
    const inject = backgroundPerform({ kind: "InjectContentScript", tabId: 1 });
    const accepted = await interpret(
      inject,
      backgroundHandlers,
      scripted(async (injection) => {
        injected.push(injection);
      }),
    );
    expect(accepted).toBe(true);
    expect(injected).toEqual([{ target: { tabId: 1 }, files: ["content.js"] }]);

    const refused = await interpret(
      inject,
      backgroundHandlers,
      scripted(async () => {
        throw new Error("Cannot access contents of url");
      }),
    );
    expect(refused).toBe(false);
  });

  it("toggles the overlay of a tab and reports whether it is now open", async () => {
    const sent: unknown[] = [];
    const base = envWith({});
    const env: BackgroundEnv = {
      ...base,
      chrome: {
        ...base.chrome,
        tabs: {
          ...base.chrome.tabs,
          sendMessage: async (tabId, message) => {
            sent.push([tabId, message]);
            return { ok: true, open: message.kind === "overlay:toggle" };
          },
        },
      },
    };
    const endMsg = await interpret(
      backgroundCmdProgram({
        kind: "ToggleOverlay",
        tab: just({ id: 2, url: just("https://example.org") }),
        overlayTabId: just(1),
      }),
      backgroundHandlers,
      env,
    );
    expect(sent).toEqual([
      [1, { kind: "overlay:close", tabId: 1 }],
      [2, { kind: "overlay:toggle", tabId: 2 }],
    ]);
    expect(endMsg).toEqual(just({ kind: "OverlayToggled", tabId: 2, open: true }));
  });

  it("replies to the registered clipboard request once, with what the offscreen document said", async () => {
    const env = envWith({
      getContexts: async () => [{ contextType: "OFFSCREEN_DOCUMENT" }],
      sendMessage: async () => ({ ok: true }),
    });
    const responses: unknown[] = [];
    const { callNo } = receivedMsg(
      contentToBackground,
      { kind: "systemClipboard:write", text: "写し" },
      "r1",
      OWN,
    );
    const reply = (response: unknown): void => void responses.push(response);
    acceptCall(env, callNo, reply, () => undefined);
    const cmd = { kind: "WriteSystemClipboard", callNo, text: "写し" } as const;
    await interpret(backgroundCmdProgram(cmd), backgroundHandlers, env);
    await interpret(backgroundCmdProgram(cmd), backgroundHandlers, env);
    expect(responses).toEqual([{ ok: true }]);
  });
});
