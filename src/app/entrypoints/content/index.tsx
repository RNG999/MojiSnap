import { createRoot } from "react-dom/client";
import { isCopySepId, parseClipItems } from "../../../entities/clip";
import { parseRunningJobs } from "../../../entities/ocr";
import {
  isOwnExtensionSender,
  startProgram,
  subscribeStorageChanges,
  type RunningProgram,
} from "../../../shared/api";
import {
  COPY_SEP_STORAGE_KEY,
  CLIP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
} from "../../../shared/config";
import { maybe } from "../../../shared/model";
import { createContentInterpreter } from "../../api/content/interpreter";
import type { ContentMsg } from "../../model/content/msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "../../model/content/state";
import { resolveKeydownMsg, updateContent } from "../../model/content/update";
import type { BgToContentMsg } from "../../model/messages";
import { ContentApp } from "./ContentApp";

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
): { readonly ok: boolean; readonly open?: boolean } {
  if (msg.type === "ocr:toggle") {
    program.dispatch({ kind: "ToggleOverlay" });
    return { ok: true, open: program.getState().panel.kind === "overlay" };
  }
  if (msg.type === "ocr:close") {
    program.dispatch({ kind: "CloseOverlay" });
    return { ok: true };
  }
  if (msg.type === "clipboard:toggle") {
    program.dispatch({ kind: "ToggleClipboard" });
    return { ok: true };
  }
  if (msg.type === "ocr:captured") {
    program.dispatch({ kind: "OcrCaptured", jobId: msg.jobId });
    return { ok: true };
  }
  if (msg.type === "ocr:progress") {
    program.dispatch({
      kind: "OcrProgress",
      jobId: msg.jobId,
      status: msg.status || "OCR認識中...",
      progress: typeof msg.progress === "number" ? msg.progress : 0,
    });
    return { ok: true };
  }
  return { ok: true };
}

function bindSubscriptions(
  program: RunningProgram<ContentModel, ContentMsg>,
  shadow: ShadowRoot,
): void {
  chrome.runtime.onMessage.addListener((msg: BgToContentMsg, sender, sendResponse) => {
    if (!isOwnExtensionSender(sender) || !msg || typeof msg !== "object") {
      return false;
    }
    sendResponse(handleRuntimeMessage(program, msg));
    return false;
  });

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
      const state = program.getState();
      const hasModifier = e.metaKey || e.ctrlKey || e.altKey;
      const isEditing =
        isEditableElement(shadow.activeElement) || isEditableElement(document.activeElement);

      if (
        !isEditing &&
        !hasModifier &&
        e.key === "/" &&
        state.panel.kind === "clipboard" &&
        state.panel.zoomedThumbnail.kind === "nothing"
      ) {
        const input = shadow.querySelector<HTMLInputElement>('input[type="search"]');
        if (input) {
          e.preventDefault();
          e.stopPropagation();
          input.focus();
          return;
        }
      }

      const msg = resolveKeydownMsg(state, e.key, hasModifier, isEditing);
      if (
        msg.kind === "nothing" &&
        e.key === "Escape" &&
        shadow.activeElement instanceof HTMLElement
      ) {
        e.preventDefault();
        e.stopPropagation();
        shadow.activeElement.blur();
        return;
      }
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
    interpreter: createContentInterpreter(),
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
