import path from "node:path";
import { ROOT_DIR } from "../shared/files.mjs";

const VAGUE_NAME_RE = /(?:^|[-./])(helper|helpers|util|utils|common)(?:[-./]|$)/iu;

export function checkNaming(allFiles) {
  const errors = [];
  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (rel.includes("_")) {
      errors.push(`${rel}: underscores '_' are forbidden in paths`);
    }
    if (VAGUE_NAME_RE.test(rel)) {
      errors.push(`${rel}: vague name (helper/util/common) is forbidden`);
    }
  }
  return errors;
}
