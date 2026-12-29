import { walkAst } from "../shared/ast.mjs";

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

function checkMotionProps(rel, key, value, fileErrors) {
  if (key === "transition" && isStringNode(value)) {
    fileErrors.push(
      `${rel}: raw transition string is forbidden (use shared/ui transitions([...]))`,
    );
  }
  if (key === "animation" && isStringNode(value)) {
    fileErrors.push(`${rel}: raw animation string is forbidden (use shared/ui animation(...))`);
  }
}

function isRawTokenValue(value, allowedLiterals) {
  if (value?.type === "Literal") {
    return !allowedLiterals.includes(value.value);
  }
  return value?.type === "TemplateLiteral";
}

function checkSurfaceProps(rel, key, value, fileErrors) {
  if (key === "borderRadius" && isRawTokenValue(value, [0, "0"])) {
    fileErrors.push(`${rel}: raw borderRadius is forbidden (use vars.radius.*)`);
  }
  if (key === "boxShadow" && value?.type === "Literal" && value.value !== "none") {
    fileErrors.push(`${rel}: raw boxShadow string is forbidden (use vars.shadow.*)`);
  }
  if (key === "fontFamily" && isRawTokenValue(value, ["inherit"])) {
    fileErrors.push(`${rel}: raw fontFamily is forbidden (use vars.font.family.*)`);
  }
  if (key === "fontSize" && isRawTokenValue(value, ["inherit"])) {
    fileErrors.push(`${rel}: raw fontSize is forbidden (use vars.font.size.*)`);
  }
}

function checkAnchorAndZIndexProps(rel, key, value, fileErrors) {
  if (
    (key === "anchorName" || key === "positionAnchor") &&
    value?.type === "Literal" &&
    typeof value.value === "string" &&
    value.value.startsWith("--")
  ) {
    fileErrors.push(
      `${rel}: raw ${key} "${value.value}" is forbidden (use shared/config constant)`,
    );
  }
  if (
    key === "zIndex" &&
    value?.type === "Literal" &&
    typeof value.value === "number" &&
    value.value > 10
  ) {
    fileErrors.push(`${rel}: magic zIndex (${value.value}) is forbidden (use vars.zIndex.max)`);
  }
}

function checkStyleProperty(rel, node, fileErrors) {
  const key = getPropertyKeyName(node);
  const value = node.value;
  checkMotionProps(rel, key, value, fileErrors);
  checkSurfaceProps(rel, key, value, fileErrors);
  checkAnchorAndZIndexProps(rel, key, value, fileErrors);

  const rawText = collectStringText(value);
  if (rawText && RAW_COLOR_RE.test(rawText)) {
    fileErrors.push(`${rel}: raw color "${rawText}" in ${key} is forbidden (use vars.color.*)`);
  }
}

function checkJsxColorAttr(rel, node, fileErrors) {
  const attrName = node.name?.type === "JSXIdentifier" ? node.name.name : "";
  const valueNode =
    node.value?.type === "JSXExpressionContainer" ? node.value.expression : node.value;
  if (attrName === "strokeWidth" && valueNode?.type === "Literal") {
    fileErrors.push(
      `${rel}: raw JSX strokeWidth (${valueNode.value}) is forbidden (use vars.icon.stroke.*)`,
    );
    return;
  }
  if (attrName !== "fill" && attrName !== "stroke") {
    return;
  }
  const rawText = collectStringText(valueNode);
  if (rawText && RAW_COLOR_RE.test(rawText)) {
    fileErrors.push(
      `${rel}: raw color "${rawText}" in JSX ${attrName} is forbidden (use vars.color.*)`,
    );
  }
}

export function checkStyleTokens(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    if (rel.endsWith(".css.ts")) {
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
