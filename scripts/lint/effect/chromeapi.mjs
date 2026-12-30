import { collectGlobalUses } from "../shared/globals.mjs";

/**
 * Reviewed chrome.* surface. Anything else fails closed: storage.sync and tabs.create can send data
 * out, onMessageExternal and onConnect accept it without the sender guard.
 */
const ALLOWED_CHROME_APIS = new Set([
  "action.onClicked",
  "commands.onCommand",
  "offscreen.createDocument",
  "offscreen.Reason",
  "runtime.ContextType",
  "runtime.getContexts",
  "runtime.getURL",
  "runtime.id",
  "runtime.onMessage",
  "runtime.sendMessage",
  "scripting.executeScript",
  "storage.local",
  "storage.onChanged",
  "storage.session",
  "tabs.captureVisibleTab",
  "tabs.query",
  "tabs.sendMessage",
]);

export function checkChromeApiAllowlist(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    for (const { path, role } of collectGlobalUses(program)) {
      if (path[0] !== "chrome" || role === "typeof") {
        continue;
      }
      const api = path.slice(1, 3).join(".");
      if (path.length < 3) {
        errors.push(
          `${rel}: "${path.join(".")}" must not be aliased or destructured (write the full chrome.* path)`,
        );
      } else if (!ALLOWED_CHROME_APIS.has(api)) {
        errors.push(
          `${rel}: chrome.${api} is not in the reviewed chrome API allowlist (check egress and sender verification first)`,
        );
      }
    }
  }
  return errors;
}
