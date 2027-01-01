import { afterEach, describe, expect, it, vi } from "vitest";
import { CLIP_STORAGE_KEY } from "../../../shared/config";
import { interpretAsync } from "../../../shared/api";
import { asClipId, just, nothing } from "../../../shared/model";
import type { ContentCmd } from "../../../pages/content";
import type { ContentMsg } from "../../../pages/content";
import { contentPerform as perform } from "../../../pages/content";
import { contentCmdProgram } from "../../../pages/content";
import { contentHandlers, type ContentEnv } from "./interpreter";

afterEach(() => {
  vi.useRealTimers();
});

function envWith(overrides: Partial<ContentEnv> = {}): ContentEnv {
  const area = { get: async () => ({}), set: async () => {} };
  return {
    chrome: {
      runtime: { id: "ext", sendMessage: async () => undefined },
      storage: { local: area, session: area },
    },
    window: {
      innerWidth: 800,
      innerHeight: 600,
      setTimeout: (handler, ms) => Number(setTimeout(handler, ms)),
      clearTimeout: (timer) => clearTimeout(timer),
      requestAnimationFrame: (callback) => Number(setTimeout(callback, 0)),
      matchMedia: () => ({ matches: false }),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    navigator: { clipboard: { writeText: async () => {} } },
    document: { execCopy: () => false },
    crypto: { randomUUID: () => "job-1" },
    Date: { now: () => 0 },
    Math: { random: () => 0 },
    dom: { focusSearch: () => {}, blurActive: () => {}, scrollFocusedIntoView: () => {} },
    sleeps: new Map(),
    ...overrides,
  };
}

function run(cmd: ContentCmd, env: ContentEnv) {
  return interpretAsync(contentCmdProgram(cmd), contentHandlers, env);
}

function after(delayMs: number, scope: string, msg: ContentMsg): ContentCmd {
  return { kind: "DispatchAfter", delayMs, scope, msg };
}

describe("content commands on the real handlers", () => {
  it("delivers a delayed message unless its scope is cancelled first, and leaves no timer behind", async () => {
    vi.useFakeTimers();
    const env = envWith();
    const fade: ContentMsg = { kind: "ToastFadeStarted", id: "t1" };
    const remove: ContentMsg = { kind: "ToastRemoved", id: "t2" };

    const cancelled = run(after(200, "toast:t1", fade), env);
    const kept = run(after(250, "toast:t2", remove), env);
    await run({ kind: "CancelSleeps", scope: "toast:t1" }, env);

    expect(await cancelled).toEqual(nothing());
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(250);
    expect(await kept).toEqual(just(remove));
    expect(env.sleeps.size).toBe(0);
  });

  it("cancels every sleep of the scope and no other", async () => {
    vi.useFakeTimers();
    const env = envWith();
    const id = asClipId("clip-1");
    const fade = run(after(100, "toast:t", { kind: "ToastFadeStarted", id: "t" }), env);
    const remove = run(after(300, "toast:t", { kind: "ToastRemoved", id: "t" }), env);
    const deleted = run(after(140, "clip:clip-1", { kind: "DeleteClipCommitted", id }), env);
    await run({ kind: "CancelSleeps", scope: "toast:t" }, env);

    expect(await Promise.all([fade, remove])).toEqual([nothing(), nothing()]);
    await vi.advanceTimersByTimeAsync(140);
    expect(await deleted).toEqual(just({ kind: "DeleteClipCommitted", id }));
  });

  it("answers a frame that came, and gives up on one that does not come in time", async () => {
    vi.useFakeTimers();
    const env = envWith();
    const came = interpretAsync(
      perform({ kind: "WaitForFrame", withinMs: 32 }),
      contentHandlers,
      env,
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(await came).toBe("arrived");
    expect(vi.getTimerCount()).toBe(0);

    const frozen = envWith({ window: { ...env.window, requestAnimationFrame: () => 0 } });
    const never = interpretAsync(
      perform({ kind: "WaitForFrame", withinMs: 32 }),
      contentHandlers,
      frozen,
    );
    await vi.advanceTimersByTimeAsync(32);
    expect(await never).toBe("timedOut");
  });

  it("runs the DOM commands through the handles of the environment", async () => {
    const focusSearch = vi.fn();
    const blurActive = vi.fn();
    const scrollFocusedIntoView = vi.fn();
    const env = envWith({ dom: { focusSearch, blurActive, scrollFocusedIntoView } });

    await run({ kind: "FocusClipboardSearch" }, env);
    await run({ kind: "BlurClipboardSearch" }, env);
    await run({ kind: "ScrollFocusedClipIntoView", delayMs: 0 }, env);
    expect(focusSearch).toHaveBeenCalledTimes(1);
    expect(blurActive).toHaveBeenCalledTimes(1);
    expect(scrollFocusedIntoView).toHaveBeenCalledWith("smooth");
  });

  it("reads storage, the viewport and ids from the environment it is given", async () => {
    const stored = { [CLIP_STORAGE_KEY]: [] };
    const area = { get: vi.fn(async () => stored), set: vi.fn(async () => {}) };
    const env = envWith({
      chrome: {
        runtime: { id: "ext", sendMessage: async () => undefined },
        storage: { local: area, session: area },
      },
    });

    const read = perform({ kind: "ReadLocalStorage", keys: [CLIP_STORAGE_KEY] });
    expect(await interpretAsync(read, contentHandlers, env)).toEqual(just(stored));
    expect(area.get).toHaveBeenCalledWith([CLIP_STORAGE_KEY]);
    expect(
      await interpretAsync(perform({ kind: "ReadViewportSize" }), contentHandlers, env),
    ).toEqual({ width: 800, height: 600 });
    expect(await interpretAsync(perform({ kind: "ReadNow" }), contentHandlers, env)).toBe(
      env.Date.now(),
    );
    expect(await interpretAsync(perform({ kind: "CreateJobId" }), contentHandlers, env)).toBe(
      "job-1",
    );
  });

  it("answers nothing from storage once the extension context is gone", async () => {
    const area = { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) };
    const gone = { runtime: { id: "", sendMessage: async () => undefined } };
    const env = envWith({ chrome: { ...gone, storage: { local: area, session: area } } });

    const read = perform({ kind: "ReadLocalStorage", keys: [CLIP_STORAGE_KEY] });
    expect(await interpretAsync(read, contentHandlers, env)).toEqual(nothing());
    expect(area.get).not.toHaveBeenCalled();
  });
});
