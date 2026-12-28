function isControlCodePoint(cp: number): boolean {
  if (cp <= 0x08 || cp === 0x0b || cp === 0x0c || (cp >= 0x0e && cp <= 0x1f)) {
    return true;
  }
  return cp >= 0x7f && cp <= 0x9f;
}

function isInvisibleFormatCodePoint(cp: number): boolean {
  return (
    cp === 0x061c ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2060 && cp <= 0x2069) ||
    cp === 0xfeff
  );
}

function isDisallowedCodePoint(cp: number): boolean {
  return isControlCodePoint(cp) || isInvisibleFormatCodePoint(cp);
}

export function sanitizeOcrText(raw: string): string {
  const normalized = raw.replace(/\r\n?/gu, "\n");
  let out = "";
  for (const ch of normalized) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && !isDisallowedCodePoint(cp)) {
      out += ch;
    }
  }
  return out;
}
