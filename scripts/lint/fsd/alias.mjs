import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { staticString } from "../shared/globals.mjs";

const allowedNamespaces = loadAllow(import.meta.url);

function specifierName(node) {
  return node.name ?? node.value;
}

function isRelative(source) {
  return staticString(source)?.startsWith(".") === true;
}

function isAllowedNamespace(source) {
  const spec = staticString(source) ?? "";
  return allowedNamespaces.some((suffix) => spec.endsWith(suffix));
}

/** Why a statement gives a binding a second name, or undefined. */
function aliasReason(node) {
  if (node.type === "ImportSpecifier" && specifierName(node.imported) !== node.local.name) {
    return `import renames "${specifierName(node.imported)}" to "${node.local.name}"`;
  }
  if (node.type === "ExportSpecifier" && specifierName(node.exported) !== node.local.name) {
    return `export renames "${node.local.name}" to "${specifierName(node.exported)}"`;
  }
  if (node.type === "ExportAllDeclaration" && node.exported) {
    return `export * as ${specifierName(node.exported)} hides the names behind a namespace`;
  }
  if (node.type !== "ImportDeclaration") {
    return undefined;
  }
  const namespace = node.specifiers.find((s) => s.type === "ImportNamespaceSpecifier");
  if (namespace && !isAllowedNamespace(node.source)) {
    return `import * as ${namespace.local.name} hides the names behind a namespace`;
  }
  const byDefault = node.specifiers.find((s) => s.type === "ImportDefaultSpecifier");
  if (byDefault && isRelative(node.source)) {
    return `default import "${byDefault.local.name}" names a module's export on the importing side`;
  }
  return undefined;
}

/**
 * The other rules recognise a function by its name (`interpretAsync`, `pure`, `vars`, …). That only
 * holds while a binding has one name in every module, so an import or export may not rename it.
 */
export function checkNoAliases(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      const reason = aliasReason(node);
      if (reason !== undefined) {
        errors.push(`${rel}: ${reason} (import and export every binding under its own name)`);
      }
    });
  }
  return errors;
}
