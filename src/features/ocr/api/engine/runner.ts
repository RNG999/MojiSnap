import { interpret, settle } from "../../../../shared/api";

import type { DirMode } from "../../../../entities/ocr";
import { err, type NeedsOf, type Result } from "../../../../shared/model";
import { recognizeOcrProgram } from "../../model/pipeline";
import type { ProgressCallback } from "../../model/types";
import { DEFAULT_FETCH_TIMEOUT_MS, type FetchResourceEnv } from "../cache/opfs";
import { restrictToAssetHosts, type FetchAnyHost } from "../cache/hosts";
import { createVocabCache, ensureVocab } from "../cache/vocab";
import { createScratchCanvases } from "../image/canvas";
import { createSessionCache, loadSession } from "../ort/session";
import { ortOcrHandlers, type OcrRuntimeEnv } from "./interpreter";

const DEFAULT_JOB_TIMEOUT_MS = 90_000;

/** 先読みは画面に出さないので、進み具合は伝えない。 */
function ignoreProgress(): void {}

/** What the OCR engine takes from the document it runs in. */
type OcrCaches = Pick<FetchResourceEnv, "downloads"> &
  Pick<OcrRuntimeEnv, "scratch" | "sessions" | "vocab">;

export type OcrHostEnv = Pick<FetchResourceEnv, "crypto" | "navigator" | "fetchAsset"> &
  Pick<OcrRuntimeEnv, "Date" | "setTimeout" | "document" | "ort" | "wasm"> &
  OcrCaches;

/**
 * The fetch of the document is narrowed here, so that nothing below holds the wider one. What the
 * handlers keep between runs is made here too, once for the host, and no module keeps any. That
 * the handlers hold no state and are run at one they are given follows Ahman & Bauer, Runners in
 * Action, ESOP 2020, 3.2; keeping it between runs and changing it in place are this code's own,
 * and so nothing is finalised as that paper's Theorem 7 would have it.
 */
export function createOcrHost({
  fetchWithoutCredentials,
  ...host
}: Omit<OcrHostEnv, "fetchAsset" | keyof OcrCaches> & {
  readonly fetchWithoutCredentials: FetchAnyHost;
}): OcrHostEnv {
  return {
    ...host,
    fetchAsset: restrictToAssetHosts(fetchWithoutCredentials),
    downloads: new Map(),
    scratch: createScratchCanvases(),
    sessions: createSessionCache(),
    vocab: createVocabCache(),
  };
}

export async function warmNdlOcr(host: OcrHostEnv): Promise<void> {
  const fetchEnv = { ...host, timeoutMs: DEFAULT_FETCH_TIMEOUT_MS };
  await ensureVocab(host.vocab, fetchEnv);
  await loadSession("deim", "レイアウトモデル", ignoreProgress, {
    fetchEnv,
    ort: host.ort,
    wasm: host.wasm,
    sessions: host.sessions,
  });
}

export async function recognizeNdlOcr(
  canvas: HTMLCanvasElement,
  dirMode: DirMode,
  onProgress: ProgressCallback,
  isCancelled: () => boolean,
  host: OcrHostEnv,
): Promise<Result<string, string>> {
  const program = recognizeOcrProgram(dirMode, canvas.width, canvas.height);
  const env: NeedsOf<typeof ortOcrHandlers> = {
    canvas,
    fetchEnv: { ...host, timeoutMs: DEFAULT_FETCH_TIMEOUT_MS },
    deadlineAt: host.Date.now() + DEFAULT_JOB_TIMEOUT_MS,
    Date: host.Date,
    setTimeout: host.setTimeout,
    document: host.document,
    scratch: host.scratch,
    ort: host.ort,
    wasm: host.wasm,
    sessions: host.sessions,
    vocab: host.vocab,
    onProgress,
    isCancelled,
  };
  const run = await settle(() => interpret(program, ortOcrHandlers, env));
  return run.ok ? run.value : err(run.error);
}
