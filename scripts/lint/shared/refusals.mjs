import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./files.mjs";

const WORK_DIR = path.join(ROOT_DIR, "node_modules/.cache/refusals");
const ERROR_RE = /(case\d+\.ts)\(\d+,\d+\): error (TS\d+)/gu;
const fileOf = (index) => `case${index}.ts`;

/**
 * What the type checker, as the project configures it, says of each piece of code: its error
 * codes, sorted, and none for code it accepts. Code here stands where a test cannot put it,
 * since a file with a type error does not pass the project's own type check.
 */
export function typeErrorsOf(codes) {
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  fs.mkdirSync(WORK_DIR, { recursive: true });
  codes.forEach((code, index) => {
    fs.writeFileSync(path.join(WORK_DIR, fileOf(index)), code);
  });
  fs.writeFileSync(
    path.join(WORK_DIR, "tsconfig.json"),
    JSON.stringify({ extends: path.join(ROOT_DIR, "tsconfig.core.json"), include: ["*.ts"] }),
  );
  const output = (() => {
    try {
      return execFileSync("pnpm", ["exec", "tsc", "--noEmit", "-p", WORK_DIR], {
        cwd: ROOT_DIR,
        encoding: "utf8",
      });
    } catch (error) {
      return error.stdout;
    }
  })();
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  const found = [...output.matchAll(ERROR_RE)];
  return codes.map((_code, index) =>
    [
      ...new Set(found.filter(([, file]) => file === fileOf(index)).map(([, , code]) => code)),
    ].toSorted(),
  );
}
