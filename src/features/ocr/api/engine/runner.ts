import { interpret } from "../../../../shared/api";

import type { DirMode } from "../../../../entities/ocr";
import type { NeedsOf } from "../../../../shared/model";
import { recognizeOcrProgram } from "../../model/pipeline";
import type { ProgressCallback } from "../../model/types";
import { DEFAULT_FETCH_TIMEOUT_MS, type FetchResourceEnv } from "../cache/opfs";
import { restrictToAssetHosts, type FetchAnyHost } from "../cache/hosts";
import { ensureVocab } from "../cache/vocab";
import { loadSession } from "../ort/session";
import { ortOcrHandlers, type OcrRuntimeEnv } from "./interpreter";

const DEFAULT_JOB_TIMEOUT_MS = 90_000;

/** 先読みは画面に出さないので、進み具合は伝えない。 */
function ignoreProgress(): void {}

/** What the OCR engine takes from the document it runs in. */
export type OcrHostEnv = Pick<FetchResourceEnv, "crypto" | "navigator" | "fetchAsset"> &
  Pick<OcrRuntimeEnv, "Date" | "setTimeout" | "document" | "ort" | "wasm">;

/** The fetch of the document is narrowed here, so that nothing below holds the wider one. */
export function createOcrHost({
  fetchWithoutCredentials,
  ...host
}: Omit<OcrHostEnv, "fetchAsset"> & {
  readonly fetchWithoutCredentials: FetchAnyHost;
}): OcrHostEnv {
  return { ...host, fetchAsset: restrictToAssetHosts(fetchWithoutCredentials) };
}

export async function warmNdlOcr(host: OcrHostEnv): Promise<void> {
  const fetchEnv = { ...host, timeoutMs: DEFAULT_FETCH_TIMEOUT_MS };
  await ensureVocab(fetchEnv);
  await loadSession("deim", "レイアウトモデル", ignoreProgress, {
    fetchEnv,
    ort: host.ort,
    wasm: host.wasm,
  });
}

export async function recognizeNdlOcr(
  canvas: HTMLCanvasElement,
  dirMode: DirMode,
  onProgress: ProgressCallback,
  isCancelled: () => boolean,
  host: OcrHostEnv,
): Promise<string> {
  const program = recognizeOcrProgram(dirMode, canvas.width, canvas.height);
  const env: NeedsOf<typeof ortOcrHandlers> = {
    canvas,
    fetchEnv: { ...host, timeoutMs: DEFAULT_FETCH_TIMEOUT_MS },
    deadlineAt: host.Date.now() + DEFAULT_JOB_TIMEOUT_MS,
    Date: host.Date,
    setTimeout: host.setTimeout,
    document: host.document,
    ort: host.ort,
    wasm: host.wasm,
    onProgress,
    isCancelled,
  };
  const result = await interpret(program, ortOcrHandlers, env);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.value;
}
