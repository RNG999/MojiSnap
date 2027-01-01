const MAX_WASM_THREADS = 4;

export interface WasmThreadFacts {
  readonly canShareMemory: boolean;
  readonly hardwareConcurrency: number;
}

/** Threads need shared memory: a cross-origin isolated document that has SharedArrayBuffer. */
export function decideWasmThreadCount(facts: WasmThreadFacts): number {
  if (!facts.canShareMemory) {
    return 1;
  }
  const cores = Number.isFinite(facts.hardwareConcurrency) ? facts.hardwareConcurrency : 2;
  return Math.max(1, Math.min(MAX_WASM_THREADS, Math.floor(cores)));
}
