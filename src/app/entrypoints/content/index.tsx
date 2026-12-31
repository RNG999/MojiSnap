import { createRoot } from "react-dom/client";
import { isCopySepId, parseClipItems } from "../../../entities/clip";
import { parseRunningJobs } from "../../../entities/ocr";
import {
  isOwnExtensionSender,
  runCmdPrograms,
  startProgram,
  subscribeStorageChanges,
  type RunningProgram,
} from "../../../shared/api";
import {
  COPY_SEP_STORAGE_KEY,
  CLIP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
} from "../../../shared/config";
import { matchKind, matchKindWithReply, maybe } from "../../../shared/model";
import { contentHandlers, createShadowDomHandles } from "../../api/content/interpreter";
import type { ContentMsg } from "../../../pages/content";
import { contentCmdProgram } from "../../../pages/content";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "../../../pages/content";
import { keydownToMsg } from "../../../pages/content";
import { updateContent } from "../../../pages/content";
import {
  parseBgToContentMsg,
  type BgToContentMsg,
  type BgToContentResponses,
  type ContentToBgMsg,
} from "../../../entities/messaging";
import { ContentApp } from "../../../pages/content";

const platform = {
  chrome: {
    runtime: {
      get id() {
        return chrome.runtime.id;
      },
      sendMessage: (message: ContentToBgMsg) =>
        chrome.runtime.sendMessage<ContentToBgMsg, unknown>(message),
    },
    storage: {
      local: {
        get: (keys: string | string[]) => chrome.storage.local.get(keys),
        set: (items: Record<string, unknown>) => chrome.storage.local.set(items),
      },
      session: { get: (keys: string | string[]) => chrome.storage.session.get(keys) },
    },
  },
  window: {
    get innerWidth() {
      return window.innerWidth;
    },
    get innerHeight() {
      return window.innerHeight;
    },
    setTimeout: (handler: () => void, ms: number) => window.setTimeout(handler, ms),
    clearTimeout: (timer: number) => window.clearTimeout(timer),
    requestAnimationFrame: (callback: () => void) => window.requestAnimationFrame(callback),
    matchMedia: (query: string) => window.matchMedia(query),
    addEventListener: (type: "copy", listener: (e: ClipboardEvent) => void, capture: boolean) =>
      window.addEventListener(type, listener, capture),
    removeEventListener: (type: "copy", listener: (e: ClipboardEvent) => void, capture: boolean) =>
      window.removeEventListener(type, listener, capture),
  },
  navigator: { clipboard: { writeText: (text: string) => navigator.clipboard.writeText(text) } },
  document: { execCopy: () => document.execCommand("copy") },
  crypto: { randomUUID: () => crypto.randomUUID() },
  Date: { now: () => Date.now() },
  Math: { random: () => Math.random() },
};

// scripts/build.mjs の inlineContentCssPlugin が vanilla-extract 出力 CSS へ置換する
const INLINE_CSS = "__MOJISNAP_INLINE_CSS__";

declare global {
  interface Window {
    mojisnapMounted?: boolean;
  }
}

function handleRuntimeMessage(
  program: RunningProgram<ContentModel, ContentMsg>,
  msg: BgToContentMsg,
  sendResponse: (response: unknown) => void,
): void {
  matchKindWithReply<BgToContentMsg, BgToContentResponses, void>(msg, sendResponse, {
    "ocr:toggle": (_toggle, reply) => {
      program.dispatch({ kind: "ToggleOverlay" });
      reply({ ok: true, open: program.getState().panel.kind === "overlay" });
    },
    "ocr:close": (_close, reply) => {
      program.dispatch({ kind: "CloseOverlay" });
      reply({ ok: true });
    },
    "clipboard:toggle": (_toggle, reply) => {
      program.dispatch({ kind: "ToggleClipboard" });
      reply({ ok: true });
    },
    "ocr:captured": ({ jobId }, reply) => {
      program.dispatch({ kind: "OcrCaptured", jobId });
      reply({ ok: true });
    },
    "ocr:progress": ({ jobId, status, progress }, reply) => {
      program.dispatch({
        kind: "OcrProgress",
        jobId,
        status,
        progress,
      });
      reply({ ok: true });
    },
  });
}

function bindSubscriptions(
  program: RunningProgram<ContentModel, ContentMsg>,
  shadow: ShadowRoot,
): void {
  chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
    if (!isOwnExtensionSender(sender)) {
      return false;
    }
    matchKind(parseBgToContentMsg(raw), {
      just: ({ value }) => handleRuntimeMessage(program, value, sendResponse),
      nothing: () => sendResponse({ ok: true }),
    });
    return false;
  });

  const sendViewport = (): void => {
    program.dispatch({
      kind: "ViewportResized",
      width: window.innerWidth,
      height: window.innerHeight,
    });
  };
  sendViewport();
  window.addEventListener("resize", sendViewport);

  subscribeStorageChanges((changes, areaName) => {
    if (areaName === "session" && changes[RUNNING_JOBS_STORAGE_KEY]) {
      program.dispatch({
        kind: "RunningJobsChanged",
        jobs: parseRunningJobs(changes[RUNNING_JOBS_STORAGE_KEY].newValue),
      });
      return;
    }
    if (areaName !== "local") {
      return;
    }
    if (changes[CLIP_STORAGE_KEY]) {
      program.dispatch({
        kind: "ClipsChanged",
        items: parseClipItems(changes[CLIP_STORAGE_KEY].newValue),
      });
    }
    if (changes[COPY_SEP_STORAGE_KEY] && isCopySepId(changes[COPY_SEP_STORAGE_KEY].newValue)) {
      program.dispatch({
        kind: "CopySepChanged",
        copySepId: changes[COPY_SEP_STORAGE_KEY].newValue,
      });
    }
  });

  bindGlobalKeydown(program, shadow);
}

function isEditableElement(el: unknown): boolean {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}

function bindGlobalKeydown(
  program: RunningProgram<ContentModel, ContentMsg>,
  shadow: ShadowRoot,
): void {
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.isComposing) {
        return;
      }
      const hasModifier = e.metaKey || e.ctrlKey || e.altKey;
      const isEditing =
        isEditableElement(shadow.activeElement) || isEditableElement(document.activeElement);
      const msg = keydownToMsg(program.getState(), e.key, hasModifier, isEditing);
      maybe(
        undefined,
        (action) => {
          e.preventDefault();
          e.stopPropagation();
          program.dispatch(action);
        },
        msg,
      );
    },
    true,
  );
}

if (!window.mojisnapMounted) {
  window.mojisnapMounted = true;

  // 拡張機能のリロード・更新後に再注入された場合、古い孤立ホストが残らないよう除去する
  document.getElementById("mojisnap-root-host")?.remove();

  const host = document.createElement("div");
  host.id = "mojisnap-root-host";

  const shadow = host.attachShadow({ mode: "closed" });

  const program = startProgram({
    init: [INITIAL_CONTENT_MODEL, [{ kind: "HydrateStorage" }]],
    update: updateContent,
    run: runCmdPrograms(contentCmdProgram, contentHandlers, {
      ...platform,
      dom: createShadowDomHandles(shadow),
      sleeps: new Map(),
    }),
  });
  bindSubscriptions(program, shadow);

  const styleEl = document.createElement("style");
  styleEl.textContent = INLINE_CSS;
  shadow.append(styleEl);

  const mountEl = document.createElement("div");
  shadow.append(mountEl);

  document.documentElement.append(host);

  const root = createRoot(mountEl);
  const render = (): void => {
    root.render(
      <ContentApp model={program.getState()} now={Date.now()} dispatch={program.dispatch} />,
    );
  };
  render();
  program.subscribe(render);
}
