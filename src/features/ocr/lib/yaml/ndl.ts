type NameEntry = readonly [number, string];

interface YamlParseState {
  readonly inNames: boolean;
  readonly listIndex: number;
  readonly entries: readonly NameEntry[];
}

function parseInlineNames(rawList: string): readonly NameEntry[] {
  return rawList.split(",").flatMap((item, index): readonly NameEntry[] => {
    const cleaned = item.trim().replace(/^['"]|['"]$/gu, "");
    return cleaned ? [[index, cleaned]] : [];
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
