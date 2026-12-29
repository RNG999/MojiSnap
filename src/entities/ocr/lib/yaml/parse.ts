import { err, ok, type Result } from "../../../../shared/model";

type NameEntry = readonly [number, string];

interface YamlParseState {
  readonly inNames: boolean;
  readonly listIndex: number;
  readonly entries: readonly NameEntry[];
}

function parseInlineNames(rawList: string): readonly NameEntry[] {
  return rawList.split(",").flatMap((item, idx): readonly NameEntry[] => {
    const cleaned = item.trim().replace(/^['"]|['"]$/gu, "");
    return cleaned ? [[idx, cleaned]] : [];
  });
}

function stepYamlLine(state: YamlParseState, rawLine: string): YamlParseState {
  const trimmed = rawLine.trim();
  if (!trimmed || trimmed.startsWith("#")) {
    return state;
  }
  if (/^names\s*:/u.test(trimmed)) {
    const inlineMatch = /^names\s*:\s*\[(.+)\]\s*$/u.exec(trimmed);
    if (inlineMatch?.[1]) {
      return {
        inNames: false,
        listIndex: state.listIndex,
        entries: [...state.entries, ...parseInlineNames(inlineMatch[1])],
      };
    }
    return { ...state, inNames: true };
  }
  if (!state.inNames) {
    return state;
  }
  if (!/^\s/u.test(rawLine) && !trimmed.startsWith("-")) {
    return { ...state, inNames: false };
  }
  const mapMatch = /^(\d+)\s*:\s*(.+)$/u.exec(trimmed);
  if (mapMatch?.[1] && mapMatch[2]) {
    const entry: NameEntry = [Number(mapMatch[1]), mapMatch[2].trim().replace(/^['"]|['"]$/gu, "")];
    return { ...state, entries: [...state.entries, entry] };
  }
  const listMatch = /^-\s*(.+)$/u.exec(trimmed);
  if (listMatch?.[1]) {
    const entry: NameEntry = [state.listIndex, listMatch[1].trim().replace(/^['"]|['"]$/gu, "")];
    return {
      ...state,
      listIndex: state.listIndex + 1,
      entries: [...state.entries, entry],
    };
  }
  return state;
}

export function parseNdlYaml(yamlText: string): ReadonlyMap<number, string> {
  const lines = yamlText.replace(/\r\n/gu, "\n").split("\n");
  const initial: YamlParseState = { inNames: false, listIndex: 0, entries: [] };
  const finalState = lines.reduce(stepYamlLine, initial);
  return new Map(finalState.entries);
}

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
