/**
 * The part of TOML 1.0 that the rule configs use: tables and arrays of tables whose values are
 * basic strings or arrays of basic strings. The rest of the language is rejected, never skipped,
 * so a config cannot say something this reader does not understand.
 */

/** One lexeme per alternative: blanks, comment, line end, basic string, bare key, punctuation. */
const TOKEN_SOURCE = String.raw`[ \t]+|#[^\n]*|\r?\n|"(?:[^"\\\n]|\\.)*"|[A-Za-z0-9_-]+|[[\]=,]`;
const SKIPPED_RE = /^[ \t#]/u;
const PUNCTUATION = new Set(["[", "]", "=", ","]);

function decodeString(raw, where) {
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${where}: invalid TOML string ${raw}`);
  }
}

function tokenOf(raw, where, start) {
  if (raw.endsWith("\n")) {
    return { kind: "newline" };
  }
  if (raw.startsWith('"')) {
    return { kind: "string", value: decodeString(raw, where) };
  }
  if (PUNCTUATION.has(raw)) {
    return { kind: raw, start };
  }
  return { kind: "key", value: raw };
}

function tokenize(text, filePath) {
  const tokens = [];
  let line = 1;
  let position = 0;
  const failIfSkipped = (matchStart) => {
    if (matchStart !== position) {
      const [rest] = text.slice(position).split("\n");
      throw new Error(`${filePath}:${line}: unsupported TOML: ${rest}`);
    }
  };
  // Tokens must follow one another without a gap: whatever the pattern skips is not TOML we read.
  for (const { 0: raw, index } of text.matchAll(new RegExp(TOKEN_SOURCE, "gu"))) {
    failIfSkipped(index);
    if (!SKIPPED_RE.test(raw)) {
      tokens.push({ ...tokenOf(raw, `${filePath}:${line}`, position), line });
    }
    line += raw.endsWith("\n") ? 1 : 0;
    position += raw.length;
  }
  failIfSkipped(text.length);
  return [...tokens, { kind: "newline", line }, { kind: "end", line }];
}

function describeToken(token) {
  if (token.kind === "string") {
    return JSON.stringify(token.value);
  }
  if (token.kind === "key") {
    return token.value;
  }
  return token.kind === "newline" || token.kind === "end" ? "the end of the line" : token.kind;
}

/** Reads tokens in order; every `take` names what the grammar expects at that point. */
function createReader(tokens, filePath) {
  let index = 0;
  const fail = (token, message) => {
    throw new Error(`${filePath}:${token.line}: ${message}`);
  };
  const peek = () => tokens[index];
  const take = (kind, expected) => {
    const token = tokens[index];
    if (token.kind !== kind) {
      fail(token, `expected ${expected}, found ${describeToken(token)}`);
    }
    index += 1;
    return token;
  };
  const skipNewlines = () => {
    while (tokens[index].kind === "newline") {
      index += 1;
    }
  };
  return { fail, peek, take, skipNewlines };
}

/** `[` string (`,` string)* `,`? `]`, with line breaks allowed between the items. */
function readArray(reader) {
  const items = [];
  reader.take("[", "'['");
  reader.skipNewlines();
  while (reader.peek().kind !== "]") {
    items.push(reader.take("string", "a string").value);
    reader.skipNewlines();
    if (reader.peek().kind !== "]") {
      reader.take(",", "',' or ']'");
      reader.skipNewlines();
    }
  }
  reader.take("]", "']'");
  return items;
}

function readKeyValue(reader, table) {
  const key = reader.take("key", "a key");
  if (Object.hasOwn(table, key.value)) {
    reader.fail(key, `duplicate key "${key.value}"`);
  }
  reader.take("=", "'='");
  const next = reader.peek();
  if (next.kind === "[") {
    table[key.value] = readArray(reader);
  } else if (next.kind === "string") {
    table[key.value] = reader.take("string", "a string").value;
  } else {
    reader.fail(next, `expected a string or an array of strings, found ${describeToken(next)}`);
  }
}

/** `[name]` opens a table; `[[name]]` appends one entry to an array of tables. */
function readHeader(reader, root) {
  const open = reader.take("[", "'['");
  const second = reader.peek();
  const isArray = second.kind === "[";
  if (isArray && reader.take("[", "'['").start !== open.start + 1) {
    reader.fail(second, "'[[' must be written without a space");
  }
  const key = reader.take("key", "a table name").value;
  const close = reader.take("]", "']'");
  if (isArray && reader.take("]", "']]'").start !== close.start + 1) {
    reader.fail(close, "']]' must be written without a space");
  }
  const existing = root[key];
  if (existing !== undefined && Array.isArray(existing) !== isArray) {
    reader.fail(open, `[${key}] and [[${key}]] cannot be mixed`);
  }
  if (!isArray) {
    if (existing !== undefined) {
      reader.fail(open, `table [${key}] is defined twice`);
    }
    root[key] = {};
    return root[key];
  }
  const entry = {};
  root[key] = [...(existing ?? []), entry];
  return entry;
}

export function parseToml(text, filePath) {
  const reader = createReader(tokenize(text, filePath), filePath);
  const root = {};
  let table = root;
  while (reader.peek().kind !== "end") {
    const token = reader.peek();
    if (token.kind === "[") {
      table = readHeader(reader, root);
    } else if (token.kind === "key") {
      readKeyValue(reader, table);
    } else if (token.kind !== "newline") {
      reader.fail(token, `expected a key or a table header, found ${describeToken(token)}`);
    }
    reader.take("newline", "the end of the line");
  }
  return root;
}
