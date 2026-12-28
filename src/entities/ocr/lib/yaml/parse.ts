function parseInlineNames(rawList: string, names: Map<number, string>): void {
  rawList.split(",").forEach((item, idx) => {
    const cleaned = item.trim().replace(/^['"]|['"]$/gu, "");
    if (cleaned) {
      names.set(idx, cleaned);
    }
  });
}

export function parseNdlYaml(yamlText: string): Map<number, string> {
  const names = new Map<number, string>();
  const lines = yamlText.replace(/\r\n/gu, "\n").split("\n");
  let inNames = false;
  let listIndex = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    if (/^names\s*:/u.test(trimmed)) {
      const inlineMatch = /^names\s*:\s*\[(.+)\]\s*$/u.exec(trimmed);
      if (inlineMatch?.[1]) {
        parseInlineNames(inlineMatch[1], names);
        inNames = false;
      } else {
        inNames = true;
      }
      continue;
    }

    if (!inNames) {
      continue;
    }
    if (!/^\s/u.test(rawLine) && !trimmed.startsWith("-")) {
      inNames = false;
      continue;
    }

    const mapMatch = /^(\d+)\s*:\s*(.+)$/u.exec(trimmed);
    if (mapMatch?.[1] && mapMatch[2]) {
      names.set(Number(mapMatch[1]), mapMatch[2].trim().replace(/^['"]|['"]$/gu, ""));
      continue;
    }

    const listMatch = /^-\s*(.+)$/u.exec(trimmed);
    if (listMatch?.[1]) {
      names.set(listIndex++, listMatch[1].trim().replace(/^['"]|['"]$/gu, ""));
    }
  }
  return names;
}

export function parseMojiYaml(yamlText: string): string[] {
  const text = yamlText.replace(/\r\n/gu, "\n");
  const match = /charset_train\s*:\s*([^\n]+)/u.exec(text);
  if (!match?.[1]) {
    throw new Error("NDLmoji.yaml から charset_train を読み取れませんでした");
  }
  let raw = match[1].trim();
  if (raw.startsWith('"') && raw.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "string") {
        raw = parsed;
      }
    } catch {
      raw = raw.slice(1, -1).replace(/\\"/gu, '"').replace(/\\\\/gu, "\\");
    }
  } else if (raw.startsWith("'") && raw.endsWith("'")) {
    raw = raw.slice(1, -1).replace(/''/gu, "'");
  }
  return Array.from(raw);
}
