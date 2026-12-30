import { walkAst } from "../shared/ast.mjs";

function collectExportedTypeNames(program) {
  const names = [];
  walkAst(program, (node) => {
    if (node.type !== "ExportNamedDeclaration") {
      return;
    }
    const decl = node.declaration;
    if (
      (decl?.type === "TSTypeAliasDeclaration" || decl?.type === "TSInterfaceDeclaration") &&
      decl.id?.type === "Identifier"
    ) {
      names.push(decl.id.name);
    }
  });
  return names;
}

export function checkNoHomonymTypes(parsedFiles) {
  const errors = [];
  const owners = new Map();

  for (const { rel, program } of parsedFiles) {
    for (const name of collectExportedTypeNames(program)) {
      const prev = owners.get(name);
      if (prev && prev !== rel) {
        errors.push(
          `${rel}: homonym exported type "${name}" already declared in ${prev} (one name, one notion)`,
        );
      } else {
        owners.set(name, rel);
      }
    }
  }
  return errors;
}
