import { err, ok, type Result } from "../../../../shared/model";

function unquoteYamlString(raw: string): string {
  if (raw.startsWith('"') && raw.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "string") {
        return parsed;
      }
    } catch {
      return raw.slice(1, -1).replace(/\\"/gu, '"').replace(/\\\\/gu, "\\");
    }
  }
  if (raw.startsWith("'") && raw.endsWith("'")) {
    return raw.slice(1, -1).replace(/''/gu, "'");
  }
  return raw;
}

export function parseMojiYaml(yamlText: string): Result<readonly string[], string> {
  const text = yamlText.replace(/\r\n/gu, "\n");
  const match = /charset_train\s*:\s*([^\n]+)/u.exec(text);
  if (!match?.[1]) {
    return err("NDLmoji.yaml から charset_train を読み取れませんでした");
  }
  return ok(Array.from(unquoteYamlString(match[1].trim())));
}
