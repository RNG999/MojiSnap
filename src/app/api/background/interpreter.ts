import type { OcrResultResponse } from "../../../entities/ocr";
import { settle, type RuntimeMessaging } from "../../../shared/api";
import { maybe, type AsyncHandler, type JobId, type NeedsOf } from "../../../shared/model";
import type { BackgroundOutcomes, BackgroundOp } from "../../model/background/ops";
import type { BackgroundToOffscreenMsg } from "../../../entities/messaging";
import { sendToOffscreen } from "../channels";
import { appendClip, clearClips, deleteClip, type ClipNeeds } from "./clip";
import { ensureOffscreenDocument, type OffscreenNeeds } from "./offscreen";
import { saveRunningJobs, type SessionNeeds } from "./session";
import { readActiveTab, sendToTab, type TabMessaging, type TabQuery } from "./tab";

type Reply = (response: OcrResultResponse) => void;
type CopyReply = (response: { readonly ok: boolean }) => void;

interface NeedsCaptureReplies {
  readonly pendingCaptureReplies: Map<JobId, Reply>;
}

interface NeedsCopyReplies {
  readonly pendingCopyReplies: Map<string, CopyReply>;
}

interface NeedsCapture {
  readonly chrome: {
    readonly tabs: {
      readonly captureVisibleTab: (
        windowId: number,
        options: { readonly format: "png" },
      ) => Promise<string>;
    };
  };
}

interface NeedsInjection {
  readonly chrome: {
    readonly scripting: {
      readonly executeScript: (injection: {
        readonly target: { readonly tabId: number };
        readonly files: string[];
      }) => Promise<unknown>;
    };
  };
}

interface NeedsOffscreenChannel {
  readonly chrome: RuntimeMessaging<BackgroundToOffscreenMsg>;
}

export function registerCaptureReply(
  { pendingCaptureReplies }: NeedsCaptureReplies,
  jobId: JobId,
  reply: Reply,
): void {
  pendingCaptureReplies.set(jobId, reply);
}

export function registerCopyReply(
  { pendingCopyReplies }: NeedsCopyReplies,
  requestId: string,
  reply: CopyReply,
): void {
  pendingCopyReplies.set(requestId, reply);
}

export const backgroundHandlers = {
  SaveRunningJobs: ({ jobs }, env: SessionNeeds) => {
    saveRunningJobs(env, jobs);
  },
  ReadActiveTab: (_op, env: TabQuery) => readActiveTab(env),
  InjectContentScript: ({ tabId }, { chrome }: NeedsInjection) =>
    chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] }).then(
      () => true,
      () => false,
    ),
  ToggleOverlay: ({ tabId }, env: TabMessaging) =>
    sendToTab(env, tabId, { kind: "ocr:toggle" }).then(
      (response) => maybe(false, ({ open }) => open, response),
      () => false,
    ),
  CaptureVisibleTab: ({ windowId }, { chrome }: NeedsCapture) =>
    settle(() => chrome.tabs.captureVisibleTab(windowId, { format: "png" })),
  NotifyTab: ({ tabId, message }, env: TabMessaging) => {
    void sendToTab(env, tabId, message).catch(() => {});
  },
  EnsureOffscreen: (_op, env: OffscreenNeeds) =>
    settle(async () => {
      await ensureOffscreenDocument(env);
      return undefined;
    }),
  RunOcrOffscreen: ({ request }, { chrome }: NeedsOffscreenChannel) =>
    settle(() => sendToOffscreen(chrome, request)),
  CancelOcrOffscreen: ({ jobId }, { chrome }: NeedsOffscreenChannel) => {
    void sendToOffscreen(chrome, { target: "offscreen", kind: "ocr:cancel", jobId }).catch(
      () => {},
    );
  },
  WarmOcrOffscreen: (_op, { chrome }: NeedsOffscreenChannel) => {
    void sendToOffscreen(chrome, { target: "offscreen", kind: "ocr:warm" }).catch(() => {});
  },
  WriteClipboardOffscreen: ({ text }, { chrome }: NeedsOffscreenChannel) =>
    sendToOffscreen(chrome, { target: "offscreen", kind: "clipboard:write", text }).then(
      (response) => maybe(false, ({ ok: copied }) => copied, response),
      () => false,
    ),
  AppendClip: ({ text, thumb }, env: ClipNeeds) =>
    appendClip(env, text, thumb).then(
      () => undefined,
      () => undefined,
    ),
  DeleteClip: ({ id }, env: ClipNeeds) => deleteClip(env, id).then(() => undefined),
  ClearClips: (_op, env: ClipNeeds) => clearClips(env).then(() => undefined),
  SendCaptureReply: ({ jobId, response }, { pendingCaptureReplies }: NeedsCaptureReplies) => {
    const reply = pendingCaptureReplies.get(jobId);
    pendingCaptureReplies.delete(jobId);
    reply?.(response);
  },
  SendCopyReply: ({ requestId, ok: copied }, { pendingCopyReplies }: NeedsCopyReplies) => {
    const reply = pendingCopyReplies.get(requestId);
    pendingCopyReplies.delete(requestId);
    reply?.({ ok: copied });
  },
} satisfies AsyncHandler<BackgroundOp, BackgroundOutcomes, never>;

export type BackgroundEnv = NeedsOf<typeof backgroundHandlers>;
