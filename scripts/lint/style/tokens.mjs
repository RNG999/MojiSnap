import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { modulesDeclaring } from "../shared/scopes.mjs";
import { callsOfImport } from "../shared/uses.mjs";

const allowedValues = loadAllow(import.meta.url);

const TOKEN_ROOT = "vars";
const CONTRACT_FACTORY = "createThemeContract";

const TOKEN_KEY_RE =
  /[cC]olor$|^(?:background|fill|stroke|boxShadow|textShadow|borderRadius|fontFamily|fontSize|transition|animation|anchorName|positionAnchor)$|^(?:border|outline)(?:Top|Right|Bottom|Left|Block|Inline)?$/u;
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

function rootName(node) {
  if (node.type === "MemberExpression") {
    return rootName(node.object);
  }
  return node.type === "Identifier" ? node.name : undefined;
}

function isTokenRead(node) {
  return node.type === "MemberExpression" && rootName(node) === TOKEN_ROOT;
}

function templateReason(key, node) {
  if (node.expressions.length === 0) {
    const text = node.quasis.map((quasi) => quasi.value.cooked).join("");
    return allowedValues.has(`${key}: ${text}`) ? undefined : `is the raw value "${text}"`;
  }
  const foreign = node.expressions.find((expression) => !isTokenRead(expression));
  if (foreign) {
    return `mixes in a value that is not read from ${TOKEN_ROOT}`;
  }
  const words = node.quasis.flatMap((quasi) => quasi.value.cooked.split(/[\s,]+/u)).filter(Boolean);
  const raw = words.find((word) => !allowedValues.has(`${key}: ${word}`));
  return raw === undefined ? undefined : `contains the raw value "${raw}"`;
}

function calleeReason(key, node) {
  const name = node.callee.type === "Identifier" ? node.callee.name : undefined;
  return name !== undefined && allowedValues.has(`${key}: ${name}()`)
    ? undefined
    : `calls ${name ?? "an expression"}(), which tokens.toml does not allow for it`;
}

/**
 * Why a value is not a token, or undefined when it is one. A value is a token when it is read from
 * `vars`, or when tokens.toml allows that exact `property: value`; everything else is raw.
 */
function rawReason(key, node, constants) {
  if (node.type === "MemberExpression") {
    return isTokenRead(node) ? undefined : `is not read from ${TOKEN_ROOT}`;
  }
  if (node.type === "CallExpression") {
    return calleeReason(key, node);
  }
  if (node.type === "Identifier") {
    const init = constants.get(node.name);
    if (init) {
      return rawReason(key, init, new Map());
    }
    return allowedValues.has(`${key}: ${node.name}`) ? undefined : `uses ${node.name}`;
  }
  if (node.type === "Literal") {
    return allowedValues.has(`${key}: ${node.value}`)
      ? undefined
      : `is the raw value ${JSON.stringify(node.value)}`;
  }
  if (node.type === "TemplateLiteral") {
    return templateReason(key, node);
  }
  if (node.type === "ConditionalExpression") {
    return rawReason(key, node.consequent, constants) ?? rawReason(key, node.alternate, constants);
  }
  return `cannot be checked (${node.type})`;
}

function localConstants(program) {
  const constants = new Map();
  const declarators = program.body
    .map((stmt) => stmt.declaration ?? stmt)
    .filter((decl) => decl.type === "VariableDeclaration")
    .flatMap((decl) => decl.declarations);
  for (const { id, init } of declarators) {
    if (id.type === "Identifier" && init && id.name !== TOKEN_ROOT) {
      constants.set(id.name, init);
    }
  }
  return constants;
}

function rawColorIn(node) {
  if (node.type === "Literal") {
    return RAW_COLOR_RE.exec(String(node.value))?.[0];
  }
  if (node.type === "TemplateLiteral") {
    return RAW_COLOR_RE.exec(node.quasis.map((quasi) => quasi.value.cooked).join(""))?.[0];
  }
  return undefined;
}

/** A property that takes no token can still carry a color, written into a gradient or a filter. */
function untokenedReason(node) {
  const color = rawColorIn(node);
  return color === undefined ? undefined : `contains the raw color "${color}"`;
}

function checkStyleProperty(rel, node, fileErrors, constants) {
  const key = getPropertyKeyName(node);
  if (node.value.type === "ObjectExpression") {
    return;
  }
  const reason = TOKEN_KEY_RE.test(key)
    ? rawReason(key, node.value, constants)
    : untokenedReason(node.value);
  if (reason !== undefined) {
    fileErrors.push(`${rel}: ${key} ${reason} (read it from ${TOKEN_ROOT}.*)`);
  }
}

function checkInlineStyle(rel, valueNode, fileErrors, constants) {
  if (valueNode?.type !== "ObjectExpression") {
    fileErrors.push(
      `${rel}: inline style must be an object literal (its properties cannot be checked otherwise)`,
    );
    return;
  }
  for (const property of valueNode.properties) {
    if (property.type === "Property") {
      checkStyleProperty(rel, property, fileErrors, constants);
    } else {
      fileErrors.push(`${rel}: spread in an inline style is forbidden (list its properties)`);
    }
  }
}

/** On a component, `stroke="bold"` is its own prop; only a literal color is certainly raw there. */
function paintReason(attrName, valueNode, constants, isHtmlElement) {
  if (isHtmlElement) {
    return rawReason(attrName, valueNode, constants);
  }
  return valueNode.type === "Literal" && RAW_COLOR_RE.test(String(valueNode.value))
    ? `is the raw value ${JSON.stringify(valueNode.value)}`
    : undefined;
}

function checkJsxAttribute(rel, node, fileErrors, constants, isHtmlElement) {
  const attrName = node.name?.type === "JSXIdentifier" ? node.name.name : "";
  const valueNode =
    node.value?.type === "JSXExpressionContainer" ? node.value.expression : node.value;
  if (attrName === "strokeWidth" && valueNode?.type === "Literal") {
    fileErrors.push(
      `${rel}: raw JSX strokeWidth (${valueNode.value}) is forbidden (use ${TOKEN_ROOT}.icon.stroke.*)`,
    );
    return;
  }
  if (attrName === "style") {
    checkInlineStyle(rel, valueNode, fileErrors, constants);
    return;
  }
  if ((attrName === "fill" || attrName === "stroke") && valueNode) {
    const reason = paintReason(attrName, valueNode, constants, isHtmlElement);
    if (reason !== undefined) {
      fileErrors.push(`${rel}: JSX ${attrName} ${reason} (read it from ${TOKEN_ROOT}.*)`);
    }
  }
}

function patternNames(pattern) {
  const names = [];
  walkAst(pattern, (node) => {
    if (node.type === "Identifier") {
      names.push(node.name);
    }
  });
  return names;
}

function tokenRootMisuse(node, contracts) {
  if (node.type === "VariableDeclarator") {
    const isContract = node.id.type === "Identifier" && contracts.has(node.init);
    return !isContract && patternNames(node.id).includes(TOKEN_ROOT)
      ? `create it with ${CONTRACT_FACTORY}`
      : undefined;
  }
  if (FUNCTION_NODES.has(node.type)) {
    return node.params.flatMap(patternNames).includes(TOKEN_ROOT)
      ? "rename the parameter"
      : undefined;
  }
  if (node.type === "ImportSpecifier" || node.type === "ExportSpecifier") {
    const outer = node.type === "ImportSpecifier" ? node.imported : node.exported;
    return (node.local.name === TOKEN_ROOT) === ((outer.name ?? outer.value) === TOKEN_ROOT)
      ? undefined
      : "do not rename it on import or export";
  }
  if (node.type === "ImportDefaultSpecifier" || node.type === "ImportNamespaceSpecifier") {
    return node.local.name === TOKEN_ROOT ? "import it by name" : undefined;
  }
  return undefined;
}

/**
 * `vars` means the theme contract everywhere: it is created once, by createThemeContract, and other
 * files get it by importing that name. A second thing called `vars` would pass as tokens.
 */
function checkTokenRootBindings(rel, program, errors) {
  const contracts = callsOfImport(program, CONTRACT_FACTORY).calls;
  walkAst(program, (node) => {
    const misuse = tokenRootMisuse(node, contracts);
    if (misuse !== undefined) {
      errors.push(`${rel}: "${TOKEN_ROOT}" is reserved for the theme contract (${misuse})`);
    }
  });
}

/**
 * createThemeContract is the function of that name that vanilla-extract exports (its docs,
 * api/create-theme-contract), so no module here declares one, and it is only ever called.
 */
function checkContractIsUnique(parsedFiles, errors) {
  for (const { rel } of modulesDeclaring(parsedFiles, CONTRACT_FACTORY)) {
    errors.push(
      `${rel}: declaring ${CONTRACT_FACTORY} is forbidden (an import of that name would then mean this one, and "${TOKEN_ROOT}" made by it would pass as the theme contract)`,
    );
  }
  const used = parsedFiles.map(({ rel, program }) => ({
    rel,
    ...callsOfImport(program, CONTRACT_FACTORY),
  }));
  for (const { rel } of used.filter(({ others }) => others.length > 0)) {
    errors.push(
      `${rel}: ${CONTRACT_FACTORY} is only called, under its own name (a contract made through another name is not seen)`,
    );
  }
  const [first, ...more] = used.filter(({ calls }) => calls.size > 0);
  for (const { rel } of more) {
    errors.push(`${rel}: a second theme contract is forbidden (${first.rel} already creates one)`);
  }
}

export function checkStyleTokens(parsedFiles) {
  const errors = [];
  checkContractIsUnique(parsedFiles, errors);
  for (const { rel, program } of parsedFiles) {
    checkTokenRootBindings(rel, program, errors);
    const constants = localConstants(program);
    if (rel.endsWith(".css.ts")) {
      walkAst(program, (node) => {
        if (node.type === "Property") {
          checkStyleProperty(rel, node, errors, constants);
        }
      });
    } else if (rel.endsWith(".tsx")) {
      walkAst(program, (node) => {
        if (node.type !== "JSXOpeningElement") {
          return;
        }
        const isHtmlElement = node.name.type === "JSXIdentifier" && /^[a-z]/u.test(node.name.name);
        for (const attribute of node.attributes) {
          if (attribute.type === "JSXAttribute") {
            checkJsxAttribute(rel, attribute, errors, constants, isHtmlElement);
          }
        }
      });
    }
  }
  return errors;
}
