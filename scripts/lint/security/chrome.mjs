import { loadAllow } from "../shared/config.mjs";
import { collectGlobalUses } from "../shared/globals.mjs";

const allowedApis = loadAllow(import.meta.url);

export function checkChromeApiAllowlist(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    for (const { path, role } of collectGlobalUses(program)) {
      if (path[0] !== "chrome" || role === "typeof") {
        continue;
      }
      const [, namespace, member] = path;
      const api = `chrome.${namespace}.${member}`;
      if (path.length < 3) {
        errors.push(
          `${rel}: "${path.join(".")}" must not be aliased or destructured (write the full chrome.* path)`,
        );
      } else if (!allowedApis.has(api)) {
        errors.push(
          `${rel}: ${api} is not in the reviewed chrome API allowlist (check egress and sender verification first)`,
        );
      }
    }
  }
  return errors;
}
