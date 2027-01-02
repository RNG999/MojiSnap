import * as fc from "fast-check";
import { assert, describe, expect, it } from "vitest";
import {
  jobCallNo,
  receivedMsg,
  backgroundToContent,
  backgroundToOffscreen,
  contentToBackground,
  offscreenToBackground,
  type BackgroundToOffscreenRequest,
  type ContentToBackgroundRequest,
  type OffscreenToBackgroundRequest,
} from "../../entities/messaging";
import type { OcrReply } from "../../entities/ocr";
import {
  contentCmdProgram,
  INITIAL_CONTENT_MODEL,
  updateContent,
  type ContentCmd,
  type ContentModel,
  type ContentMsg,
  type ContentSignature,
} from "../../pages/content";
import type { RuntimeMessaging } from "../../shared/api";
import {
  undeferred,
  asJobId,
  just,
  maybe,
  nothing,
  ok,
  type Effect,
  type OpCall,
  type JobId,
  type Maybe,
  type OpOf,
  type OutcomeOf,
  type SignatureOf,
} from "../../shared/model";
import type { BackgroundCmd } from "../model/background/cmd";
import type { BackgroundMsg } from "../model/background/msg";
import { backgroundCmdProgram } from "../model/background/program";
import type { BackgroundSignature } from "../model/background/signature";
import { INITIAL_BACKGROUND_MODEL, type BackgroundModel } from "../model/background/state";
import { updateBackground } from "../model/background/update";
import type { OffscreenCmd } from "../model/offscreen/cmd";
import type { OffscreenMsg } from "../model/offscreen/msg";
import { offscreenCmdProgram } from "../model/offscreen/program";
import type { OffscreenSignature } from "../model/offscreen/signature";
import { INITIAL_OFFSCREEN_MODEL, type OffscreenModel } from "../model/offscreen/state";
import { updateOffscreen } from "../model/offscreen/update";
import { backgroundHandlers } from "./background/interpreter";
import type { TabMessaging } from "./background/tabChannel";
import { contentHandlers } from "./content/interpreter";
import { acceptCall, type NeedsCalls } from "./calls";
import { offscreenHandlers } from "./offscreen/interpreter";
import { isOffscreenSender, isOwnSender } from "../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

const offscreenSender = { id: "x", url: "offscreen" };
assert(isOffscreenSender(offscreenSender, { id: "x", getURL: () => "offscreen" }));
const OFFSCREEN = offscreenSender;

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

/** What a browser carries: the receiver holds the call, and what it replies is the response. */
function carry(calls: NeedsCalls, callNo: string, tell: () => void): Promise<unknown> {
  return new Promise<unknown>((reply) => {
    const held = acceptCall(calls, callNo, reply, tell);
    return held ? undefined : reply(undefined);
  });
}

type Outcomes<S extends SignatureOf<S>> = {
  readonly [K in keyof S & string]?: (op: OpOf<S, K>) => OutcomeOf<S, K> | Promise<OutcomeOf<S, K>>;
};

function unhandled(op: { readonly kind: string }): never {
  throw new Error(`this test does not handle the operation ${op.kind}`);
}

function afterOp<S extends SignatureOf<S>, A>(node: OpCall<S, A>, outcomes: Outcomes<S>) {
  return node.unpack(async (op, cont) => cont(await (outcomes[op.kind] ?? unhandled)(op)));
}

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

  /** One program: its model, and its commands run to where each rests or waits for a response. */
  function part<Model, Msg, Cmd, S extends SignatureOf<S>>(
    initial: Model,
    update: (model: Model, msg: Msg) => readonly [Model, readonly Cmd[]],
    programOf: (cmd: Cmd) => Effect<S, Maybe<Msg>> | undefined,
    outcomes: Outcomes<S>,
  ) {
    const own = { model: initial, tell };
    const run = async (program: Effect<S, Maybe<Msg>>): Promise<void> => {
      const reached = undeferred(program);
      return reached.tag === "impure"
        ? run(await afterOp(reached, outcomes))
        : maybe(reached.value, undefined, tell);
    };
    function tell(msg: Msg): void {
      const [next, cmds] = update(own.model, msg);
      own.model = next;
      for (const program of cmds.flatMap((cmd) => programOf(cmd) ?? [])) {
        void run(program).catch((error: unknown) => failures.push(error));
      }
    }
    return own;
  }

  const contentChrome = runtimeOf<ContentToBackgroundRequest>((sent) => {
    const msg = receivedMsg(contentToBackground, sent, crypto.randomUUID(), OWN);
    const tell = (): void => background.tell({ kind: "Content", msg, from: SENDER });
    return carry(backgroundCalls, msg.callNo, tell);
  });
  const backgroundChrome = runtimeOf<BackgroundToOffscreenRequest>((sent) => {
    const msg = receivedMsg(backgroundToOffscreen, sent, crypto.randomUUID(), OWN);
    return carry(offscreenCalls, msg.callNo, () => offscreen.tell({ kind: "Background", msg }));
  });
  const offscreenChrome = runtimeOf<OffscreenToBackgroundRequest>((sent) => {
    const msg = receivedMsg(offscreenToBackground, sent, crypto.randomUUID(), OFFSCREEN);
    return carry(backgroundCalls, msg.callNo, () => background.tell({ kind: "Offscreen", msg }));
  });
  const sendToTab: TabMessaging["chrome"]["tabs"]["sendMessage"] = (_tabId, sent) => {
    const msg = receivedMsg(backgroundToContent, sent, crypto.randomUUID(), OWN);
    return carry(contentCalls, msg.callNo, () => content.tell({ kind: "Background", msg }));
  };
  const tabs: TabMessaging = { chrome: { tabs: { sendMessage: sendToTab } } };

  const content = part<ContentModel, ContentMsg, ContentCmd, ContentSignature>(
    initialContent,
    updateContent,
    (cmd) =>
      ["CaptureAndRunOcr", "ocr:cancel", "Reply"].includes(cmd.kind)
        ? contentCmdProgram(cmd)
        : undefined,
    {
      ReadViewportSize: () => ({ width: 800, height: 600 }),
      "ocr:capture": (op) => contentHandlers["ocr:capture"](op, { chrome: contentChrome }),
      "ocr:cancel": (op) => contentHandlers["ocr:cancel"](op, { chrome: contentChrome }),
      Reply: (op) => contentHandlers.Reply(op, contentCalls),
    },
  );

  const background = part<BackgroundModel, BackgroundMsg, BackgroundCmd, BackgroundSignature>(
    INITIAL_BACKGROUND_MODEL,
    updateBackground,
    (cmd) =>
      ["RunCaptureFlow", "ReplyCapture", "ocr:cancel", "ocr:progress", "Reply"].includes(cmd.kind)
        ? backgroundCmdProgram(cmd)
        : undefined,
    {
      CaptureVisibleTab: () => ok("data:image/png;base64,AA=="),
      EnsureOffscreen: () => ok(undefined),
      "ocr:screenshotTaken": (op) => backgroundHandlers["ocr:screenshotTaken"](op, tabs),
      "ocr:progress": (op) => backgroundHandlers["ocr:progress"](op, tabs),
      "ocr:run": (op) => backgroundHandlers["ocr:run"](op, { chrome: backgroundChrome }),
      "ocr:cancel": (op) => backgroundHandlers["ocr:cancel"](op, { chrome: backgroundChrome }),
      AppendClip: (op) => void savedClips.push(op.text),
      Reply: (op) => backgroundHandlers.Reply(op, backgroundCalls),
    },
  );

  const offscreen = part<OffscreenModel, OffscreenMsg, OffscreenCmd, OffscreenSignature>(
    INITIAL_OFFSCREEN_MODEL,
    updateOffscreen,
    (cmd) =>
      cmd.kind === "Reply" || cmd.kind === "ocr:progress" ? offscreenCmdProgram(cmd) : undefined,
    {
      Reply: (op) => offscreenHandlers.Reply(op, offscreenCalls),
      "ocr:progress": (op) => offscreenHandlers["ocr:progress"](op, { chrome: offscreenChrome }),
    },
  );

  /** The OCR engine finishing the job offscreen is running: its response, then the next job. */
  function completeOffscreenJob(jobId: JobId, text: string): void {
    const { active, cancelledJobIds } = offscreen.model;
    if (active.kind !== "running" || active.jobId !== jobId) {
      return;
    }
    const response: OcrReply = cancelledJobIds.includes(jobId)
      ? { kind: "cancelled" }
      : { kind: "recognized", text, copied: true, thumb: nothing() };
    offscreen.tell({ kind: "JobFinished", jobId });
    offscreenHandlers.Reply({ kind: "Reply", callNo: jobCallNo(jobId), response }, offscreenCalls);
  }

  function happen(event: SystemEvent): void {
    if (event.kind === "StartOcr" && !backgroundCalls.pendingCalls.has(jobCallNo(event.jobId))) {
      content.tell({ kind: "RepaintedWithoutExtensionUi", jobId: event.jobId, ...SAMPLE_PAINT });
    } else if (event.kind === "CancelOcr") {
      content.tell({ kind: "Clipboard", msg: { kind: "CancelJob", jobId: event.jobId } });
    } else if (event.kind === "OffscreenProgress") {
      offscreen.tell({ ...event, kind: "ProgressEmitted", status: "OCR認識中..." });
    } else if (event.kind === "OffscreenComplete") {
      completeOffscreenJob(event.jobId, event.text);
    } else if (event.kind === "ToggleClipboard") {
      const msg = receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "toggle", OWN);
      content.tell({ kind: "Background", msg });
    }
  }

  /** One thing happens, and everything it sets off runs until each program rests or waits. */
  async function step(event: SystemEvent): Promise<void> {
    happen(event);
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
          for (const event of events) {
            const prevClips = system.savedClips.length;
            const wasCancelled =
              event.kind === "OffscreenComplete" &&
              system.background.model.jobs[event.jobId]?.cancelled === true;
            await system.step(event);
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
