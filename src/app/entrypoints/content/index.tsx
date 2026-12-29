import { createRoot } from "react-dom/client";
import { isCopySepId, parseClipItems } from "../../../entities/clip";
import { DIR_MODES, parseRunningJobs } from "../../../entities/ocr";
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
import { createContentInterpreter } from "../../api/content/interpreter";
import type { ContentMsg } from "../../model/content/msg";
import {
  INITIAL_CONTENT_MODEL,
  type ClipboardPanelState,
  type ContentModel,
  type OverlayPanelState,
} from "../../model/content/state";
import { updateContent } from "../../model/content/update";
import type { RuntimeMessage } from "../../model/messages";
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
  msg: RuntimeMessage,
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

function bindSubscriptions(program: RunningProgram<ContentModel, ContentMsg>): void {
  chrome.runtime.onMessage.addListener((msg: RuntimeMessage, sender, sendResponse) => {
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

  bindGlobalKeydown(program);
}

function handleOverlayKeydown(
  e: KeyboardEvent,
  overlay: OverlayPanelState,
  dir: ContentModel["dir"],
  dispatch: (msg: ContentMsg) => void,
): void {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    dispatch(overlay.panelOpen ? { kind: "OverlayTogglePanel" } : { kind: "CloseOverlay" });
    return;
  }
  if (overlay.drag.kind === "dragging" || e.metaKey || e.ctrlKey || e.altKey) {
    return;
  }
  const lower = e.key.toLowerCase();
  if (lower === "v") {
    e.preventDefault();
    e.stopPropagation();
    const idx = DIR_MODES.findIndex((m) => m.id === dir);
    const nextDir = DIR_MODES[(idx + 1) % DIR_MODES.length]?.id ?? "auto";
    dispatch({ kind: "ChangeDir", dir: nextDir });
  } else if (lower === "c") {
    e.preventDefault();
    e.stopPropagation();
    dispatch({ kind: "OpenClipboard" });
  }
}

function handleClipboardKeydown(
  e: KeyboardEvent,
  clipboard: ClipboardPanelState,
  dispatch: (msg: ContentMsg) => void,
): void {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    if (clipboard.zoomedImg.kind === "just") {
      dispatch({ kind: "ClipboardCloseZoom" });
    } else if (clipboard.previewId.kind === "just") {
      dispatch({ kind: "ClipboardClosePreview" });
    } else {
      dispatch({ kind: "CloseClipboard" });
    }
    return;
  }
  if (
    clipboard.zoomedImg.kind === "nothing" &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    e.key.toLowerCase() === "s"
  ) {
    e.preventDefault();
    e.stopPropagation();
    dispatch({ kind: "OpenOverlay" });
  }
}

function bindGlobalKeydown(program: RunningProgram<ContentModel, ContentMsg>): void {
  window.addEventListener(
    "keydown",
    (e) => {
      const state = program.getState();
      if (state.panel.kind === "overlay") {
        handleOverlayKeydown(e, state.panel, state.dir, program.dispatch);
        return;
      }
      if (state.panel.kind === "clipboard") {
        handleClipboardKeydown(e, state.panel, program.dispatch);
        return;
      }
      if (e.key === "Escape" && Object.values(state.activeJobs).some((j) => !j.cancelled)) {
        e.preventDefault();
        e.stopPropagation();
        program.dispatch({ kind: "CancelLatestActiveJob" });
      }
    },
    true,
  );
}

if (!window.mojisnapMounted) {
  window.mojisnapMounted = true;

  const program = startProgram({
    init: [INITIAL_CONTENT_MODEL, [{ kind: "HydrateStorage" }]],
    update: updateContent,
    interpreter: createContentInterpreter(),
  });
  bindSubscriptions(program);

  // 拡張機能のリロード・更新後に再注入された場合、古い孤立ホストが残らないよう除去する
  document.getElementById("mojisnap-root-host")?.remove();

  const host = document.createElement("div");
  host.id = "mojisnap-root-host";

  const shadow = host.attachShadow({ mode: "closed" });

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
