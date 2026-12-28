import { createRoot } from "react-dom/client";
import { isJoinSepId, type HistoryItem } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import {
  isOwnExtensionSender,
  startProgram,
  subscribeStorageChanges,
  type RunningProgram,
} from "../../../shared/api";
import {
  HISTORY_STORAGE_KEY,
  JOIN_SEP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
} from "../../../shared/config";
import { toSafeImageDataUrl } from "../../../shared/model";
import { createContentInterpreter } from "../../api/content/interpreter";
import type { ContentMsg } from "../../model/content/msg";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "../../model/content/state";
import { updateContent } from "../../model/content/update";
import type { RuntimeMessage } from "../../model/messages";
import { App } from "./ContentApp";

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
    return { ok: true, open: program.getState().panel === "overlay" };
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

function sanitizeHistoryList(raw: unknown): HistoryItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return (raw as HistoryItem[]).map((item) => ({
    ...item,
    thumb: toSafeImageDataUrl(item.thumb),
  }));
}

function sanitizeRunningJobs(raw: unknown): RunningJob[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return (raw as RunningJob[]).map((job) => ({
    ...job,
    thumb: toSafeImageDataUrl(job.thumb),
  }));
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
        jobs: sanitizeRunningJobs(changes[RUNNING_JOBS_STORAGE_KEY].newValue),
      });
      return;
    }
    if (areaName !== "local") {
      return;
    }
    if (changes[HISTORY_STORAGE_KEY]) {
      program.dispatch({
        kind: "HistoryChanged",
        items: sanitizeHistoryList(changes[HISTORY_STORAGE_KEY].newValue),
      });
    }
    if (changes[JOIN_SEP_STORAGE_KEY] && isJoinSepId(changes[JOIN_SEP_STORAGE_KEY].newValue)) {
      program.dispatch({
        kind: "JoinSepChanged",
        joinSepId: changes[JOIN_SEP_STORAGE_KEY].newValue,
      });
    }
  });

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape") {
        return;
      }
      const state = program.getState();
      if (state.panel !== "closed") {
        return;
      }
      const hasActive = Object.values(state.activeJobs).some((j) => !j.cancelled);
      if (hasActive) {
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
  host.style.cssText = "position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;";

  const shadow = host.attachShadow({ mode: "closed" });

  const styleEl = document.createElement("style");
  styleEl.textContent = INLINE_CSS;
  shadow.append(styleEl);

  const mountEl = document.createElement("div");
  shadow.append(mountEl);

  document.documentElement.append(host);

  createRoot(mountEl).render(<App program={program} />);
}
