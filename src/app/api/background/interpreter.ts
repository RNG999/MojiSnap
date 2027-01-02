import { settle } from "../../../shared/api";
import { type AsyncHandler, type NeedsOf } from "../../../shared/model";
import type { BackgroundSignature } from "../../model/background/signature";
import { backgroundToOffscreen } from "../../../entities/messaging";
import { replyToCall, type NeedsCalls } from "../calls";
import { askChannel, tellChannel } from "../channels";
import {
  appendClip,
  clearClips,
  deleteClip,
  editClip,
  revertStoredClipToExtracted,
  type ClipNeeds,
} from "./clip";
import { ensureOffscreenDocument, type OffscreenNeeds } from "./offscreen";
import { saveRunningJobs, type SessionNeeds } from "./session";
import { readActiveTab, type TabQuery } from "./tab";
import { askTab, tellTab } from "./tabChannel";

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

const askOffscreen = askChannel(backgroundToOffscreen);
const tellOffscreen = tellChannel(backgroundToOffscreen);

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
  CaptureVisibleTab: ({ windowId }, { chrome }: NeedsCapture) =>
    settle(() => chrome.tabs.captureVisibleTab(windowId, { format: "png" })),
  EnsureOffscreen: (_op, env: OffscreenNeeds) =>
    settle(async () => {
      await ensureOffscreenDocument(env);
      return undefined;
    }),
  "ocr:run": askOffscreen,
  "clipboard:write": askOffscreen,
  "ocr:cancel": tellOffscreen,
  "ocr:warm": tellOffscreen,
  "overlay:toggle": askTab,
  "overlay:close": tellTab,
  "clips:toggle": tellTab,
  "ocr:screenshotTaken": tellTab,
  "ocr:progress": tellTab,
  AppendClip: ({ text, thumb }, env: ClipNeeds) =>
    appendClip(env, text, thumb).then(
      () => undefined,
      () => undefined,
    ),
  DeleteClip: ({ id }, env: ClipNeeds) => deleteClip(env, id).then(() => undefined),
  EditClip: ({ id, text }, env: ClipNeeds) => editClip(env, id, text).then(() => undefined),
  RevertClipToExtracted: ({ id }, env: ClipNeeds) =>
    revertStoredClipToExtracted(env, id).then(() => undefined),
  ClearClips: (_op, env: ClipNeeds) => clearClips(env).then(() => undefined),
  Reply: (reply, env: NeedsCalls) => {
    replyToCall(env, reply);
  },
} as const satisfies AsyncHandler<BackgroundSignature, never>;

export type BackgroundEnv = NeedsOf<typeof backgroundHandlers>;
