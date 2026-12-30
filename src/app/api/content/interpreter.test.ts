import { afterEach, describe, expect, it, vi } from "vitest";
import { asClipId } from "../../../shared/model";
import type { ContentMsg } from "../../model/content/msg";
import { createContentInterpreter } from "./interpreter";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const NO_DOM = { focusSearch: () => {}, blurActive: () => {}, scrollFocusedIntoView: () => {} };

describe("createContentInterpreter (Handler boundary)", () => {
  it("schedules and cancels toast fade/remove timers cleanly", () => {
    vi.useFakeTimers();
    const dispatched: ContentMsg[] = [];
    const interpreter = createContentInterpreter(NO_DOM);

    interpreter.ScheduleToastFade({ kind: "ScheduleToastFade", id: "t1", delayMs: 200 }, (m) =>
      dispatched.push(m),
    );
    interpreter.CancelToastTimers({ kind: "CancelToastTimers", id: "t1" }, () => {});
    vi.advanceTimersByTime(500);
    expect(dispatched).toEqual([]);

    interpreter.ScheduleToastFade({ kind: "ScheduleToastFade", id: "t2", delayMs: 100 }, (m) =>
      dispatched.push(m),
    );
    interpreter.ScheduleToastRemove({ kind: "ScheduleToastRemove", id: "t2", delayMs: 250 }, (m) =>
      dispatched.push(m),
    );
    vi.advanceTimersByTime(300);
    expect(dispatched).toEqual([
      { kind: "ToastFadeStarted", id: "t2" },
      { kind: "ToastRemoved", id: "t2" },
    ]);
  });

  it("dispatches DeleteClipCommitted after ScheduleDeleteClip delay", () => {
    vi.useFakeTimers();
    const dispatched: ContentMsg[] = [];
    const interpreter = createContentInterpreter(NO_DOM);
    const id = asClipId("clip-1");

    interpreter.ScheduleDeleteClip({ kind: "ScheduleDeleteClip", id, delayMs: 140 }, (m) =>
      dispatched.push(m),
    );
    vi.advanceTimersByTime(140);
    expect(dispatched).toEqual([{ kind: "DeleteClipCommitted", id }]);
  });

  it("interprets FocusClipboardSearch, BlurClipboardSearch, and ScrollFocusedClipIntoView via DOM handles", () => {
    const focusSearch = vi.fn();
    const blurActive = vi.fn();
    const scrollFocusedIntoView = vi.fn();
    const interpreter = createContentInterpreter({
      focusSearch,
      blurActive,
      scrollFocusedIntoView,
    });

    interpreter.FocusClipboardSearch({ kind: "FocusClipboardSearch" }, () => {});
    interpreter.BlurClipboardSearch({ kind: "BlurClipboardSearch" }, () => {});
    interpreter.ScrollFocusedClipIntoView(
      { kind: "ScrollFocusedClipIntoView", delayMs: 0 },
      () => {},
    );
    expect(focusSearch).toHaveBeenCalledTimes(1);
    expect(blurActive).toHaveBeenCalledTimes(1);
    expect(scrollFocusedIntoView).toHaveBeenCalledTimes(1);
  });
});
