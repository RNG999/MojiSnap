import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * The runs of the Lean model of the pure layer (Authority.evaluate), as its `conformance`
 * program prints them: for each term, the events the outside sees and the value, or null for the
 * value when the run ends at a refused outcome. Needs Lean (mise install).
 */
export function modelRuns() {
  const printed = execFileSync("lake", ["exe", "conformance"], {
    cwd: fileURLToPath(new URL("../proofs", import.meta.url)),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(printed);
}
