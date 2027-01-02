export {
  filterClips,
  findMatchSpans,
  getVisibleClips,
  sliceHighlightSegments,
  tokenizeSearchQuery,
  type HighlightSegment,
  type TextSpan,
} from "./lib/search";
export { findChangedSpan } from "./lib/changedSpan";
export { formatSnippetParts, type SnippetParts } from "./lib/snippet";
export {
  replaceClipText,
  DRAFT_SIDES,
  isDraftOutdated,
  parseClipItems,
  revertClipTextToExtracted,
  toStoredClipItems,
  type ClipItem,
  type ClipTextDraft,
  type DraftSide,
} from "./model/clip";
export { COPY_SEPS, isCopySepId, type CopySepId } from "./model/separator";
