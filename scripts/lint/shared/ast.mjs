import fs from "node:fs";
import path from "node:path";
import { parseSync } from "oxc-parser";
import { ANY_TEST_RE, ROOT_DIR } from "./files.mjs";

export function parseSourceFiles(allFiles) {
  const parsed = [];
  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (!/\.(ts|tsx)$/u.test(rel) || ANY_TEST_RE.test(rel)) {
      continue;
    }
    const code = fs.readFileSync(full, "utf8");
    const result = parseSync(rel, code, { sourceType: "module" });
    parsed.push({ rel, program: result.program, comments: result.comments });
  }
  return parsed;
}

export function parseTestFiles(allFiles) {
  const parsed = [];
  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (!/\.(ts|tsx)$/u.test(rel) || !ANY_TEST_RE.test(rel)) {
      continue;
    }
    const code = fs.readFileSync(full, "utf8");
    const result = parseSync(rel, code, { sourceType: "module" });
    parsed.push({ rel, program: result.program, comments: result.comments });
  }
  return parsed;
}

export function walkAst(node, visit) {
  if (!node || typeof node !== "object") {
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      walkAst(item, visit);
    }
    return;
  }
  if (typeof node.type === "string") {
    visit(node);
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "type" || key === "start" || key === "end") {
      continue;
    }
    if (value && typeof value === "object") {
      walkAst(value, visit);
    }
  }
}
