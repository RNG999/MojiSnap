import { isArray, isRecord, isString } from "../../../shared/lib/guard";
import {
  isClipId,
  isMaybeOf,
  fromMaybe,
  nothing,
  just,
  toSafeImageDataUrl,
  type ClipId,
  type Maybe,
  type SafeImageDataUrl,
} from "../../../shared/model";

export interface ClipItem {
  readonly id: ClipId;
  readonly text: string;
  readonly thumb: Maybe<SafeImageDataUrl>;
  readonly createdAt: number;
  /** The text as it was recognized, kept only while `text` differs from it. */
  readonly extractedText: Maybe<string>;
}

/** The text the recognition gave, whatever was edited since. */
function extractedTextOf(item: ClipItem): string {
  return fromMaybe(item.extractedText, item.text);
}

/** The clip with its text replaced; the recognized text is kept so that it can be brought back. */
export function replaceClipText(item: ClipItem, text: string): ClipItem {
  const extracted = extractedTextOf(item);
  return { ...item, text, extractedText: text === extracted ? nothing() : just(extracted) };
}

/** The clip with the text the recognition gave. */
export function revertClipTextToExtracted(item: ClipItem): ClipItem {
  return { ...item, text: extractedTextOf(item), extractedText: nothing() };
}

export const DRAFT_SIDES = [
  { id: "mine", label: "編集中" },
  { id: "latest", label: "最新" },
] as const satisfies ReadonlyArray<{ readonly id: string; readonly label: string }>;

/** Which of the two texts is looked at once the clip was changed elsewhere. */
export type DraftSide = (typeof DRAFT_SIDES)[number]["id"];

/** The text typed in place of a clip's, with the text the typing started from. */
export interface ClipTextDraft {
  readonly text: string;
  readonly startedFrom: string;
  readonly side: DraftSide;
}

/** Whether the clip's text was changed elsewhere since the draft was started. */
export function isDraftOutdated(draft: ClipTextDraft, item: ClipItem): boolean {
  return draft.startedFrom !== item.text;
}

/**
 * A clip as chrome.storage.local keeps it; a clip without a thumbnail stores "". Users already
 * have data in this shape, so a change here needs parseClipItems to keep reading the old one.
 */
interface StoredClipItem {
  readonly id: string;
  readonly text: string;
  readonly thumb: string;
  readonly createdAt: number;
  readonly extractedText: Maybe<string>;
}

export function toStoredClipItems(items: readonly ClipItem[]): readonly StoredClipItem[] {
  return items.map((item) => ({ ...item, thumb: fromMaybe<string>(item.thumb, "") }));
}

const isStoredExtractedText = isMaybeOf(isString);

/** A clip stored before editing existed has no such field, and reads as never edited. */
function parseExtractedText(raw: unknown, text: string): Maybe<string> {
  return isStoredExtractedText(raw) && raw.kind === "just" && raw.value !== text ? raw : nothing();
}

export function parseClipItems(raw: unknown): readonly ClipItem[] {
  if (!isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): readonly ClipItem[] =>
    isRecord(entry) &&
    isClipId(entry["id"]) &&
    typeof entry["text"] === "string" &&
    typeof entry["createdAt"] === "number"
      ? [
          {
            id: entry["id"],
            text: entry["text"],
            thumb: toSafeImageDataUrl(entry["thumb"]),
            createdAt: entry["createdAt"],
            extractedText: parseExtractedText(entry["extractedText"], entry["text"]),
          },
        ]
      : [],
  );
}
