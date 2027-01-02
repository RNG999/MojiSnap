import { createExceptionFilter, listExceptions, loadAllow } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const readsNothingOutside = loadAllow(import.meta.url);
const grantedByPurity = listExceptions(new URL("purity.mjs", import.meta.url));

/** "Promise.reject" and "instanceof HTMLElement" are judged by their first word. */
function isAmbient(kind) {
  return !readsNothingOutside.has(kind.split(/[ .]/u)[0]);
}

export function ambientGrants(exceptions) {
  const grants = new Map();
  for (const { files = [], what = [] } of exceptions) {
    for (const file of files) {
      grants.set(file, [...(grants.get(file) ?? []), ...what.filter(isAmbient)]);
    }
  }
  return grants;
}

/**
 * Ambient authority is what a file gets by naming it: a global or a package. Only the files of
 * effect/ambient.toml may be granted it by effect/purity.toml; every other file is handed what it
 * uses. A wrapper that narrows what it is handed holds only while nothing below can name the
 * original (Devriese, Birkedal & Piessens, EuroS&P 2016, section 2, after Example 2).
 */
export function checkAmbientAuthority(parsedFiles) {
  const errors = [];
  const grants = ambientGrants(grantedByPurity);
  for (const { rel } of parsedFiles) {
    const violations = (grants.get(rel) ?? []).map((kind) => ({
      kind: "ambient authority",
      message: `effect/purity.toml: "${kind}" is ambient authority, which "${rel}" may not be granted; hand it in from an entrypoint`,
    }));
    reportWithExceptions(rel, violations, errors);
  }
  return errors;
}
