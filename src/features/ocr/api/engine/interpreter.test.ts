import { describe, expect, it, vi } from "vitest";
import { interpret } from "../../../../shared/api";
import { bind, err, perform, pure } from "../../../../shared/model";
import { NDLOCR_ASSETS } from "../../config/assets";
import type { FetchResourceEnv } from "../cache/opfs";
import { createVocabCache } from "../cache/vocab";
import type { OcrSignature } from "../../model/signature";
import { ortOcrHandlers } from "./interpreter";

type Reads = Pick<OcrSignature, "ReadCancelled" | "ReadNow">;

const ensureVocab = perform<Pick<OcrSignature, "EnsureVocab">, "EnsureVocab">({
  kind: "EnsureVocab",
});

function unexpectedFetch(): never {
  throw new Error("no fetch is expected");
}

/** A cache with nothing in it and nowhere to write, and the given way to fetch. */
function storage(fetchAsset: FetchResourceEnv["fetchAsset"]) {
  const removeEntry = vi.fn().mockResolvedValue(undefined);
  const dir = { getFileHandle: () => Promise.reject(new Error("not found")), removeEntry };
  const fetchEnv: FetchResourceEnv = {
    timeoutMs: 1_000,
    fetchAsset,
    crypto: { subtle: { digest: () => Promise.reject(new Error("no digest is expected")) } },
    navigator: {
      storage: {
        getDirectory: vi.fn().mockResolvedValue({
          getDirectoryHandle: vi.fn().mockResolvedValue(dir),
        }),
      },
    },
    downloads: new Map(),
  };
  return { fetchEnv, removeEntry };
}

describe("ortOcrHandlers", () => {
  it("reads whether the job is cancelled and the clock, and decides nothing", async () => {
    const both = bind(perform<Reads, "ReadCancelled">({ kind: "ReadCancelled" }), (cancelled) =>
      bind(perform<Reads, "ReadNow">({ kind: "ReadNow" }), (now) => pure({ cancelled, now })),
    );
    const env = { isCancelled: () => true, Date: { now: () => 1_500 } };
    expect(await interpret(both, ortOcrHandlers, env)).toEqual({ cancelled: true, now: 1_500 });
  });

  it("gives a vocabulary that no source has as that failure, and drops nothing from the cache", async () => {
    const { fetchEnv, removeEntry } = storage(() => Promise.reject(new Error("refused")));
    const env = { vocab: createVocabCache(), fetchEnv };
    expect(await interpret(ensureVocab, ortOcrHandlers, env)).toEqual(
      err({ kind: "assetUnavailable", file: NDLOCR_ASSETS.ndlYaml.file, reason: "fetchFailed" }),
    );
    expect(removeEntry.mock.calls).toEqual(
      NDLOCR_ASSETS.ndlYaml.urls.map(() => [`${NDLOCR_ASSETS.ndlYaml.file}.part`]),
    );
  });

  it("gives a rejection no step foresaw as a failure with its message", async () => {
    const fetchEnv = {
      ...storage(unexpectedFetch).fetchEnv,
      navigator: { storage: { getDirectory: () => Promise.reject(new Error("no storage")) } },
    };
    const env = { vocab: createVocabCache(), fetchEnv };
    expect(await interpret(ensureVocab, ortOcrHandlers, env)).toEqual(
      err({ kind: "failed", message: "no storage" }),
    );
  });
});
