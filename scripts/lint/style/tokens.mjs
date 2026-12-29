import { walkAst } from "../shared/ast.mjs";
import { loadExceptionSet } from "../shared/config.mjs";

const ALLOWED_TOKEN_FILES = loadExceptionSet(import.meta.url);

const RAW_COLOR_RE = /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab)\s*\(/u;

function getPropertyKeyName(node) {
  if (node.key?.type === "Identifier") {
    return node.key.name;
  }
  if (node.key?.type === "Literal" && typeof node.key.value === "string") {
    return node.key.value;
  }
  return "";
}

function isStringNode(node) {
  return (
    (node?.type === "Literal" && typeof node.value === "string") || node?.type === "TemplateLiteral"
  );
}

function collectStringText(node) {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node?.type === "TemplateLiteral") {
    return (node.quasis ?? []).map((q) => q.value?.raw ?? "").join("");
  }
  return "";
}

function checkMotionProps(rel, key, value, errors) {
  if (key === "transition" && isStringNode(value)) {
    errors.push(
      `${rel}: 生の transition 文字列は禁止です（shared/ui の transitions([...]) を使ってください）`,
    );
  }
  if (key === "animation" && isStringNode(value)) {
    errors.push(
      `${rel}: 生の animation 文字列は禁止です（shared/ui の animation(...) を使ってください）`,
    );
  }
}

function isRawTokenValue(value, allowedLiterals) {
  if (value?.type === "Literal") {
    return !allowedLiterals.includes(value.value);
  }
  return value?.type === "TemplateLiteral";
}

function checkSurfaceProps(rel, key, value, errors) {
  if (key === "borderRadius" && isRawTokenValue(value, [0, "0"])) {
    errors.push(`${rel}: 生の borderRadius 値は禁止です（vars.radius.* を使ってください）`);
  }
  if (key === "boxShadow" && value?.type === "Literal" && value.value !== "none") {
    errors.push(`${rel}: 生の boxShadow 文字列は禁止です（vars.shadow.* を使ってください）`);
  }
  if (key === "fontFamily" && isRawTokenValue(value, ["inherit"])) {
    errors.push(`${rel}: 生の fontFamily 文字列は禁止です（vars.font.family.* を使ってください）`);
  }
  if (key === "fontSize" && isRawTokenValue(value, ["inherit"])) {
    errors.push(`${rel}: 生の fontSize 値は禁止です（vars.font.size.* を使ってください）`);
  }
}

function checkAnchorAndZIndexProps(rel, key, value, errors) {
  if (
    (key === "anchorName" || key === "positionAnchor") &&
    value?.type === "Literal" &&
    typeof value.value === "string" &&
    value.value.startsWith("--")
  ) {
    errors.push(
      `${rel}: ${key} に生文字列 "${value.value}" は禁止です（shared/config の定数を使ってください）`,
    );
  }
  if (
    key === "zIndex" &&
    value?.type === "Literal" &&
    typeof value.value === "number" &&
    value.value > 10
  ) {
    errors.push(
      `${rel}: zIndex に大きなマジックナンバー (${value.value}) は禁止です（vars.zIndex.max を使ってください）`,
    );
  }
}

function checkStyleProperty(rel, node, errors) {
  const key = getPropertyKeyName(node);
  const value = node.value;
  checkMotionProps(rel, key, value, errors);
  checkSurfaceProps(rel, key, value, errors);
  checkAnchorAndZIndexProps(rel, key, value, errors);

  const rawText = collectStringText(value);
  if (rawText && RAW_COLOR_RE.test(rawText)) {
    errors.push(
      `${rel}: ${key} に生カラー "${rawText}" は禁止です（shared/ui/tokens.css.ts の vars.color.* を使ってください）`,
    );
  }
}

function checkJsxColorAttr(rel, node, errors) {
  const attrName = node.name?.type === "JSXIdentifier" ? node.name.name : "";
  const valueNode =
    node.value?.type === "JSXExpressionContainer" ? node.value.expression : node.value;
  if (attrName === "strokeWidth" && valueNode?.type === "Literal") {
    errors.push(
      `${rel}: JSX strokeWidth に生値 (${valueNode.value}) は禁止です（vars.icon.stroke.* を使ってください）`,
    );
    return;
  }
  if (attrName !== "fill" && attrName !== "stroke") {
    return;
  }
  const rawText = collectStringText(valueNode);
  if (rawText && RAW_COLOR_RE.test(rawText)) {
    errors.push(
      `${rel}: JSX ${attrName}="${rawText}" に生カラーは禁止です（vars.color.* を使ってください）`,
    );
  }
}

export function checkStyleTokens(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (rel.endsWith(".css.ts") && !ALLOWED_TOKEN_FILES.has(rel)) {
      walkAst(program, (node) => {
        if (node.type === "Property") {
          checkStyleProperty(rel, node, errors);
        }
      });
    } else if (rel.endsWith(".tsx")) {
      walkAst(program, (node) => {
        if (node.type === "JSXAttribute") {
          checkJsxColorAttr(rel, node, errors);
        }
      });
    }
  }
  return errors;
}
