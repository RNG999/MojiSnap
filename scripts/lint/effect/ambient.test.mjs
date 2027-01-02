import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { ambientGrants, checkAmbientAuthority } from "./ambient.mjs";

const BELOW = "src/shared/api/chrome/storage.ts";
const ENTRYPOINT = "src/app/entrypoints/content/index.tsx";

describe("effect/ambient.mjs", () => {
  it("ambient: counts a global or a package as ambient authority, but not waiting or instanceof", () => {
    const grants = ambientGrants([
      { files: [BELOW], what: ["chrome.storage", "async", "Promise", "Promise.reject"] },
      { files: [BELOW, ENTRYPOINT], what: ["instanceof HTMLElement", "import react-dom/client"] },
      { files: [ENTRYPOINT], what: ["typeof SharedArrayBuffer", "fetch"] },
    ]);

    expect(grants.get(BELOW)).toEqual(["chrome.storage", "import react-dom/client"]);
    expect(grants.get(ENTRYPOINT)).toEqual([
      "import react-dom/client",
      "typeof SharedArrayBuffer",
      "fetch",
    ]);
  });

  it("ambient: the real effect/purity.toml grants ambient authority to the entrypoints only", () => {
    const files = [BELOW, ENTRYPOINT].map((rel) => parseModule(rel, ""));
    expect(
      checkAmbientAuthority(files).filter((error) => !error.includes("stale exception")),
    ).toEqual([]);
  });
});
