import fs from "node:fs";
import path from "node:path";
import { ANY_TEST_RE, ROOT_DIR } from "./files.mjs";

const REACT_HOOK_CALL_RE =
  /\buse(?:State|Effect|LayoutEffect|Ref|Memo|Callback|Reducer|Context|Transition|DeferredValue|SyncExternalStore|Id|ImperativeHandle)\s*\(/u;

export function checkAlgebra(allFiles) {
  const errors = [];
  for (const full of allFiles) {
    const rel = path.relative(ROOT_DIR, full);
    if (!/\.(ts|tsx)$/u.test(rel) || ANY_TEST_RE.test(rel)) {
      continue;
    }
    const code = fs.readFileSync(full, "utf8");
    const isModel = /\/model\//u.test(rel);

    if (/\bswitch\s*\(/u.test(code)) {
      errors.push(`${rel}: switch 文は禁止です（matchKind / matchBy を使用してください）`);
    }
    if (/\|\s*null\b|\bnull\s*\|/u.test(code)) {
      errors.push(`${rel}: null 型ユニオンは禁止です（Maybe<T> を使用してください）`);
    }
    if (/\):\s*(?:Promise<)?[^;\n{]*\|\s*undefined\b/u.test(code)) {
      errors.push(`${rel}: 戻り値型に '| undefined' は禁止です（Maybe<T> を返してください）`);
    }
    if (
      isModel &&
      rel !== "src/shared/model/maybe.ts" &&
      /\|\s*undefined\b|\bundefined\s*\|/u.test(code)
    ) {
      errors.push(`${rel}: model/ 内で '| undefined' は禁止です（Maybe<T> を使用してください）`);
    }
    if (isModel && /\bthrow\b/u.test(code)) {
      errors.push(`${rel}: model/ 内で throw は禁止です（Result<T, E> を返してください）`);
    }
    if (REACT_HOOK_CALL_RE.test(code)) {
      errors.push(
        `${rel}: React Hook は全面禁止です（状態・副作用は TEA model/cmd に集約してください）`,
      );
    }
  }
  return errors;
}
