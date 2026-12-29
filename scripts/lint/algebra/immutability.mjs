import { walkAst } from "../shared/ast.mjs";

const TEST_FILE_RE = /\.(?:test|pbt|fuzz|e2e)\.ts$/u;

// DOM / Canvas / TypedArray / ランタイム副作用シェルなど仕様上ミュータブルな境界ファイルのみ明示許可
const MUTABLE_BOUNDARY_FILES = new Set([
  // TypedArray / ML 数値カーネル
  "src/entities/ocr/lib/parseq/decoder.ts",
  "src/entities/ocr/lib/parseq/tensor.ts",
  "src/entities/ocr/lib/image/visibility.ts",
  "src/entities/ocr/api/ort/deim.ts",
  "src/entities/ocr/api/ort/parseq.ts",
  // DOM / Canvas / ブラウザ API 境界
  "src/entities/ocr/lib/image/canvas.ts",
  "src/app/api/offscreen/canvas.ts",
  "src/app/api/offscreen/clipboard.ts",
  "src/shared/lib/clipboard/copy.ts",
  "src/app/api/content/reader.ts",
  "src/entities/ocr/api/cache/opfs.ts",
  "src/entities/ocr/api/cache/config.ts",
  "src/entities/ocr/api/ort/session.ts",
  // TEA / 拡張ランタイム状態シェル
  "src/shared/api/tea.ts",
  "src/shared/model/effect.ts",
  "src/app/api/background/store.ts",
  "src/app/api/background/tab.ts",
  "src/app/api/background/offscreen.ts",
  "src/app/api/content/interpreter.ts",
  "src/entities/ocr/api/engine/interpreter.ts",
  "src/app/entrypoints/background/index.ts",
  "src/app/entrypoints/content/index.tsx",
  "src/app/entrypoints/offscreen/index.ts",
]);

const GLOBAL_BANNED_ARRAY_METHODS = new Set([
  "sort",
  "reverse",
  "splice",
  "pop",
  "shift",
  "unshift",
]);

const BOUNDARY_ONLY_ARRAY_METHODS = new Set(["push", "fill", "copyWithin"]);

function getMethodName(callee) {
  if (callee?.type === "MemberExpression" && callee.property?.type === "Identifier") {
    return callee.property.name;
  }
  return "";
}

function isObjectAssignCall(node) {
  return (
    node.type === "CallExpression" &&
    node.callee?.type === "MemberExpression" &&
    node.callee.object?.type === "Identifier" &&
    node.callee.object.name === "Object" &&
    node.callee.property?.type === "Identifier" &&
    node.callee.property.name === "assign"
  );
}

function checkGlobalImmutability(rel, node, errors) {
  if (node.type === "UnaryExpression" && node.operator === "delete") {
    errors.push(`${rel}: delete 演算子による破壊的変更は禁止です`);
  }
  if (isObjectAssignCall(node)) {
    errors.push(
      `${rel}: Object.assign による破壊的マージは禁止です（スプレッド構文を使ってください）`,
    );
  }
  if (node.type === "CallExpression") {
    const method = getMethodName(node.callee);
    if (GLOBAL_BANNED_ARRAY_METHODS.has(method)) {
      errors.push(`${rel}: 破壊的メソッド .${method}() は禁止です（非破壊版を使ってください）`);
    }
  }
}

function checkStrictImmutability(rel, node, errors) {
  if (node.type === "VariableDeclaration" && node.kind === "let") {
    errors.push(`${rel}: let による再代入は禁止です（const を使ってください）`);
  }
  if (node.type === "UpdateExpression") {
    errors.push(`${rel}: ${node.operator} による破壊的インクリメント/デクリメントは禁止です`);
  }
  if (node.type === "AssignmentExpression" && node.left?.type === "MemberExpression") {
    errors.push(`${rel}: プロパティ/配列への破壊的代入は禁止です`);
  }
  if (node.type === "CallExpression") {
    const method = getMethodName(node.callee);
    if (BOUNDARY_ONLY_ARRAY_METHODS.has(method)) {
      errors.push(`${rel}: 破壊的メソッド .${method}() は禁止です`);
    }
  }
  if (node.type === "TSPropertySignature" && !node.readonly) {
    const keyName = node.key?.name ?? "";
    errors.push(`${rel}: プロパティ "${keyName}" には readonly を付けてください`);
  }
}

export function checkImmutability(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (TEST_FILE_RE.test(rel)) {
      continue;
    }
    const isBoundary = MUTABLE_BOUNDARY_FILES.has(rel);
    walkAst(program, (node) => {
      checkGlobalImmutability(rel, node, errors);
      if (!isBoundary) {
        checkStrictImmutability(rel, node, errors);
      }
    });
  }
  return errors;
}
