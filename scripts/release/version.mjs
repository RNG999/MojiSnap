import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const VERSION_FILES = ["package.json", "public/manifest.json"];
const VERSION_FIELD_RE = /("version":\s*")([^"]+)(")/u;

function parts(version) {
  return version.split(".").map(Number);
}

export function isNewer(next, prev) {
  const [a, b] = [parts(next), parts(prev)];
  const index = [0, 1, 2].find((i) => (a[i] ?? 0) !== (b[i] ?? 0));
  return index !== undefined && (a[index] ?? 0) > (b[index] ?? 0);
}

/**
 * YYYY.MDD.N (N = nth release of the day), e.g. 2026.1230.1. Month and day share one number because
 * semver allows exactly three parts, and neither semver nor Chrome allows leading zeros.
 */
export function nextVersion(current, date) {
  const [year, monthDay, count] = parts(current);
  const today = [date.getFullYear(), (date.getMonth() + 1) * 100 + date.getDate()];
  const first = [...today, 1].join(".");
  return isNewer(first, current) ? first : [year, monthDay, count + 1].join(".");
}

function readVersion(content) {
  return JSON.parse(content).version;
}

function bump() {
  const contents = VERSION_FILES.map((rel) => fs.readFileSync(path.join(rootDir, rel), "utf8"));
  const current = readVersion(contents[0]);
  const next = nextVersion(current, new Date());
  VERSION_FILES.forEach((rel, i) => {
    fs.writeFileSync(path.join(rootDir, rel), contents[i].replace(VERSION_FIELD_RE, `$1${next}$3`));
  });
  execFileSync(process.execPath, [path.join(rootDir, "scripts/docs/sync.mjs")], {
    cwd: rootDir,
    stdio: "inherit",
  });
  console.log(`[version] ${current} -> ${next}`);
}

function check(baseRef) {
  const [current, manifest] = VERSION_FILES.map((rel) =>
    readVersion(fs.readFileSync(path.join(rootDir, rel), "utf8")),
  );
  const base = readVersion(
    execFileSync("git", ["show", `${baseRef}:package.json`], { cwd: rootDir, encoding: "utf8" }),
  );
  if (current !== manifest || !isNewer(current, base)) {
    console.error(
      `[version] package.json=${current}, manifest.json=${manifest} must match and be newer than ${baseRef}=${base}. Run \`pnpm run version:bump\`.`,
    );
    process.exit(1);
  }
  console.log(`[version] OK (${base} -> ${current})`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, baseRef] = process.argv.slice(2);
  if (command === "bump") {
    bump();
  } else if (command === "check" && baseRef) {
    check(baseRef);
  } else {
    console.error("Usage: version.mjs bump | check <base-ref>");
    process.exit(1);
  }
}
