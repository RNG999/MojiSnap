import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  jobCallNo,
  receivedBackgroundToContentMsg,
  receivedBackgroundToOffscreenMsg,
  receivedContentToBackgroundMsg,
  receivedOffscreenToBackgroundMsg,
  type BackgroundToOffscreenMsg,
  type ContentToBackgroundMsg,
  type OffscreenToBackgroundMsg,
} from "../../entities/messaging";
import type { OcrResultResponse } from "../../entities/ocr";
import {
  contentCmdProgram,
  INITIAL_CONTENT_MODEL,
  updateContent,
  type ContentCmd,
  type ContentModel,
} from "../../pages/content";
import type { RuntimeMessaging } from "../../shared/api";
import { asJobId, just, maybe, nothing, type JobId, type Maybe } from "../../shared/model";
import type { BackgroundCmd } from "../model/background/cmd";
import { backgroundCmdProgram } from "../model/background/program";
import { INITIAL_BACKGROUND_MODEL } from "../model/background/state";
import { updateBackground } from "../model/background/update";
import type { OffscreenCmd } from "../model/offscreen/cmd";
import { offscreenCmdProgram } from "../model/offscreen/program";
import { INITIAL_OFFSCREEN_MODEL } from "../model/offscreen/state";
import { updateOffscreen } from "../model/offscreen/update";
import { backgroundHandlers } from "./background/interpreter";
import type { TabMessaging } from "./background/tab";
import { contentHandlers } from "./content/interpreter";
import { acceptCall, type NeedsCalls } from "./calls";
import { offscreenHandlers } from "./offscreen/interpreter";

type SystemEvent =
  | { readonly kind: "StartOcr"; readonly jobId: JobId }
  | { readonly kind: "CancelOcr"; readonly jobId: JobId }
  | { readonly kind: "OffscreenProgress"; readonly progress: number; readonly now: number }
  | { readonly kind: "OffscreenComplete"; readonly jobId: JobId; readonly text: string }
  | { readonly kind: "ToggleClipboard" };

const SAMPLE_PAINT = { rect: { x: 10, y: 10, width: 120, height: 60 }, overlapsToast: false };
const SENDER = { tabId: just(1), windowId: just(1) };

function runtimeOf<Msg>(sendMessage: (msg: Msg) => Promise<unknown>): RuntimeMessaging<Msg> {
  return { runtime: { id: "test", sendMessage } };
}

/** What a browser carries: the receiver holds the call, and what it replies is the answer. */
function carry(calls: NeedsCalls, callNo: string, tell: () => void): Promise<unknown> {
  return new Promise<unknown>((reply) => {
    const held = acceptCall(calls, callNo, reply, tell);
    return held ? undefined : reply(undefined);
  });
}

type Program<Op, Msg> =
  | { readonly tag: "pure"; readonly value: Maybe<Msg> }
  | {
      readonly tag: "impure";
      readonly op: Op;
      readonly cont: (answer: unknown) => Program<Op, Msg>;
    };

/**
 * The three programs in one place, wired by the real senders and reply registries. What a
 * browser would carry between them, each fake runtime hands straight to the receiving program.
 */
function createSystem(initialContent: ContentModel = INITIAL_CONTENT_MODEL) {
  const failures: unknown[] = [];
  const savedClips: string[] = [];
  const contentCalls: NeedsCalls = { pendingCalls: new Map() };
  const backgroundCalls: NeedsCalls = { pendingCalls: new Map() };
  const offscreenCalls: NeedsCalls = { pendingCalls: new Map() };

  /** One program: its model, and its commands run to where each rests or waits for an answer. */
  function part<Model, Msg, Cmd, Op>(
    initial: Model,
    update: (model: Model, msg: Msg) => readonly [Model, readonly Cmd[]],
    programOf: (cmd: Cmd) => Program<Op, Msg> | undefined,
    answer: (op: Op) => unknown,
  ) {
    const own = { model: initial, tell };
    const run = async (program: Program<Op, Msg>): Promise<void> =>
      program.tag === "impure"
        ? run(program.cont(await answer(program.op)))
        : maybe(undefined, tell, program.value);
    function tell(msg: Msg): void {
      const [next, cmds] = update(own.model, msg);
      own.model = next;
      for (const program of cmds.flatMap((cmd) => programOf(cmd) ?? [])) {
        void run(program).catch((error: unknown) => failures.push(error));
      }
    }
    return own;
  }

  const contentChrome = runtimeOf<ContentToBackgroundMsg>((sent) => {
    const msg = receivedContentToBackgroundMsg(sent, crypto.randomUUID());
    const tell = (): void => background.tell({ kind: "Content", msg, from: SENDER });
    return carry(backgroundCalls, msg.callNo, tell);
  });
  const backgroundChrome = runtimeOf<BackgroundToOffscreenMsg>((sent) => {
    const msg = receivedBackgroundToOffscreenMsg(sent, crypto.randomUUID());
    return carry(offscreenCalls, msg.callNo, () => offscreen.tell({ kind: "Background", msg }));
  });
  const offscreenChrome = runtimeOf<OffscreenToBackgroundMsg>((sent) => {
    const msg = receivedOffscreenToBackgroundMsg(sent, crypto.randomUUID());
    return carry(backgroundCalls, msg.callNo, () => background.tell({ kind: "Offscreen", msg }));
  });
  const sendToTab: TabMessaging["chrome"]["tabs"]["sendMessage"] = (_tabId, sent) => {
    const msg = receivedBackgroundToContentMsg(sent, crypto.randomUUID());
    return carry(contentCalls, msg.callNo, () => content.tell({ kind: "Background", msg }));
  };
  const tabs: TabMessaging = { chrome: { tabs: { sendMessage: sendToTab } } };

  const content = part(
    initialContent,
    updateContent,
    (cmd: ContentCmd) =>
      ["CaptureAndRunOcr", "SendRuntimeMessage", "Reply"].includes(cmd.kind)
        ? contentCmdProgram(cmd)
        : undefined,
    (op) => {
      if (op.kind === "ReadViewportSize") {
        return { width: 800, height: 600 };
      }
      if (op.kind === "RequestCapture") {
        return contentHandlers.RequestCapture(op, { chrome: contentChrome });
      }
      if (op.kind === "SendRuntimeMessage") {
        return contentHandlers.SendRuntimeMessage(op, { chrome: contentChrome });
      }
      if (op.kind === "Reply") {
        return contentHandlers.Reply(op, contentCalls);
      }
      throw new Error(`content asked for an operation this test does not answer: ${op.kind}`);
    },
  );

  const background = part(
    INITIAL_BACKGROUND_MODEL,
    updateBackground,
    (cmd: BackgroundCmd) =>
      ["RunCaptureFlow", "ReplyCapture", "CancelOcrOffscreen", "NotifyTab", "Reply"].includes(
        cmd.kind,
      )
        ? backgroundCmdProgram(cmd)
        : undefined,
    (op) => {
      if (op.kind === "CaptureVisibleTab") {
        return { ok: true, value: "data:image/png;base64,AA==" };
      }
      if (op.kind === "EnsureOffscreen") {
        return { ok: true, value: undefined };
      }
      if (op.kind === "NotifyTab") {
        return backgroundHandlers.NotifyTab(op, tabs);
      }
      if (op.kind === "RunOcrOffscreen") {
        return backgroundHandlers.RunOcrOffscreen(op, { chrome: backgroundChrome });
      }
      if (op.kind === "CancelOcrOffscreen") {
        return backgroundHandlers.CancelOcrOffscreen(op, { chrome: backgroundChrome });
      }
      if (op.kind === "AppendClip") {
        return void savedClips.push(op.text);
      }
      if (op.kind === "Reply") {
        return backgroundHandlers.Reply(op, backgroundCalls);
      }
      throw new Error(`background asked for an operation this test does not answer: ${op.kind}`);
    },
  );

  const offscreen = part(
    INITIAL_OFFSCREEN_MODEL,
    updateOffscreen,
    (cmd: OffscreenCmd) =>
      cmd.kind === "Reply" || cmd.kind === "SendProgressToBackground"
        ? offscreenCmdProgram(cmd)
        : undefined,
    (op) => {
      if (op.kind === "Reply") {
        return offscreenHandlers.Reply(op, offscreenCalls);
      }
      if (op.kind === "SendProgressToBackground") {
        return offscreenHandlers.SendProgressToBackground(op, { chrome: offscreenChrome });
      }
      throw new Error(`offscreen asked for an operation this test does not answer: ${op.kind}`);
    },
  );

  /** The OCR engine finishing the job offscreen is running: its answer, then the next job. */
  function completeOffscreenJob(jobId: JobId, text: string): void {
    const { active, cancelledJobIds } = offscreen.model;
    if (active.kind !== "running" || active.jobId !== jobId) {
      return;
    }
    const response: OcrResultResponse = cancelledJobIds.includes(jobId)
      ? { kind: "cancelled" }
      : { kind: "ok", text, copied: true, thumb: nothing() };
    offscreen.tell({ kind: "JobFinished", jobId });
    offscreenHandlers.Reply({ kind: "Reply", callNo: jobCallNo(jobId), response }, offscreenCalls);
  }

  function happen(ev: SystemEvent): void {
    if (ev.kind === "StartOcr" && !backgroundCalls.pendingCalls.has(jobCallNo(ev.jobId))) {
      content.tell({ kind: "CleanPaintReady", jobId: ev.jobId, ...SAMPLE_PAINT });
    } else if (ev.kind === "CancelOcr") {
      content.tell({ kind: "Clipboard", msg: { kind: "CancelJob", jobId: ev.jobId } });
    } else if (ev.kind === "OffscreenProgress") {
      offscreen.tell({ ...ev, kind: "ProgressEmitted", status: "OCR認識中..." });
    } else if (ev.kind === "OffscreenComplete") {
      completeOffscreenJob(ev.jobId, ev.text);
    } else if (ev.kind === "ToggleClipboard") {
      const msg = receivedBackgroundToContentMsg({ kind: "clipboard:toggle" }, crypto.randomUUID());
      content.tell({ kind: "Background", msg });
    }
  }

  /** One thing happens, and everything it sets off runs until each program rests or waits. */
  async function step(ev: SystemEvent): Promise<void> {
    happen(ev);
    await new Promise((settled) => setImmediate(settled));
    expect(failures).toEqual([]);
  }

  return {
    content,
    background,
    offscreen,
    savedClips,
    /** The calls still waiting for a response: content's, then background's, then offscreen's. */
    awaited: (): readonly string[] =>
      [contentCalls, backgroundCalls, offscreenCalls].flatMap((calls) => [
        ...calls.pendingCalls.keys(),
      ]),
    step,
    /** The OCR engine finishes every job offscreen still has, in the order offscreen runs them. */
    drain: async (): Promise<void> => {
      while (offscreen.model.active.kind === "running") {
        await step({
          kind: "OffscreenComplete",
          jobId: offscreen.model.active.jobId,
          text: "drain",
        });
      }
    },
  };
}

const arbJobId = fc.constantFrom("job-1", "job-2").map(asJobId);

const arbSystemEvent: fc.Arbitrary<SystemEvent> = fc.oneof(
  arbJobId.map((jobId): SystemEvent => ({ kind: "StartOcr", jobId })),
  arbJobId.map((jobId): SystemEvent => ({ kind: "CancelOcr", jobId })),
  fc
    .record({
      progress: fc.double({ min: 0, max: 1, noNaN: true }),
      now: fc.integer({ min: 0, max: 2000 }),
    })
    .map((p): SystemEvent => ({ kind: "OffscreenProgress", ...p })),
  fc
    .record({ jobId: arbJobId, text: fc.constantFrom("", "認識結果A", "認識結果B") })
    .map((p): SystemEvent => ({ kind: "OffscreenComplete", ...p })),
  fc.constant<SystemEvent>({ kind: "ToggleClipboard" }),
);

describe("Composed 3-party Poly system PBT (Content x Background x Offscreen)", () => {
  it("never saves clips for cancelled jobs and leaves zero ghost jobs after all inflight jobs drain", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(arbSystemEvent, { minLength: 1, maxLength: 40 }),
        async (events) => {
          const system = createSystem();
          for (const ev of events) {
            const prevClips = system.savedClips.length;
            const wasCancelled =
              ev.kind === "OffscreenComplete" &&
              system.background.model.jobs[ev.jobId]?.cancelled === true;
            await system.step(ev);
            if (wasCancelled) {
              expect(system.savedClips.length).toBe(prevClips);
            }
          }
          await system.drain();

          expect(Object.keys(system.background.model.jobs)).toEqual([]);
          expect(Object.keys(system.content.model.activeJobs)).toEqual([]);
          expect(system.offscreen.model.active.kind).toBe("idle");
          expect(system.offscreen.model.queue).toEqual([]);
          expect(system.offscreen.model.cancelledJobIds).toEqual([]);
          expect(system.awaited()).toEqual([]);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("carries one capture from the page through background and offscreen and back", async () => {
    const jobId = asJobId("job-1");
    const system = createSystem({ ...INITIAL_CONTENT_MODEL, toastHiddenForCapture: true });
    await system.step({ kind: "StartOcr", jobId });
    expect(Object.keys(system.background.model.jobs)).toEqual([jobId]);
    expect(system.offscreen.model.active).toMatchObject({ kind: "running", jobId });
    expect(system.awaited()).toEqual([jobCallNo(jobId), jobCallNo(jobId)]);
    expect(system.content.model.toastHiddenForCapture).toBe(false);

    await system.step({ kind: "OffscreenComplete", jobId, text: "認識結果A" });
    expect(system.savedClips).toEqual(["認識結果A"]);
    expect(system.background.model.jobs).toEqual({});
    expect(system.content.model.activeJobs).toEqual({});
    expect(system.awaited()).toEqual([]);
  });

  it("saves nothing for a capture the page cancelled while offscreen was running it", async () => {
    const jobId = asJobId("job-1");
    const system = createSystem();
    await system.step({ kind: "StartOcr", jobId });
    await system.step({ kind: "CancelOcr", jobId });
    expect(system.offscreen.model.cancelledJobIds).toEqual([jobId]);

    await system.step({ kind: "OffscreenComplete", jobId, text: "認識結果A" });
    expect(system.savedClips).toEqual([]);
    expect(system.background.model.jobs).toEqual({});
    expect(system.offscreen.model.cancelledJobIds).toEqual([]);
    expect(system.awaited()).toEqual([]);
  });
});
