import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import { originOf, staticString } from "../shared/globals.mjs";
import { collectBindingUses, collectGlobalUses } from "../shared/uses.mjs";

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

/** `const run = interpret; run(...)`: a call the other rules would not know as one of `interpret`. */
function callsUnderAnotherName(program) {
  return collectBindingUses(program)
    .filter(({ role, binding }) => role === "call" && originOf(binding) !== binding)
    .map(({ binding }) => [binding.name, originOf(binding)])
    .filter(([, origin]) => origin.kind === "import")
    .map(([name, origin]) => `"${name}" is another name for the import "${origin.name}"`);
}

/** `const parse = JSON.parse`: the same for a global. */
function renamedGlobals(program) {
  return collectGlobalUses(program)
    .filter(({ renamed, path }) => renamed && path.length > 0)
    .map(({ path }) => `a declaration gives the global "${path.join(".")}" another name`);
}

/**
 * The other rules recognise a function by its name (`interpret`, `pure`, `vars`, …). That only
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
    for (const reason of [...callsUnderAnotherName(program), ...renamedGlobals(program)]) {
      errors.push(`${rel}: ${reason} (call it by its own name)`);
    }
  }
  return errors;
}
