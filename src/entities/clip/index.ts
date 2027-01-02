export {
  filterClips,
  findMatchSpans,
  getVisibleClips,
  sliceHighlightSegments,
  tokenizeSearchQuery,
  type HighlightSegment,
  type TextSpan,
} from "./lib/search";
export { formatSnippetParts, type SnippetParts } from "./lib/snippet";
export {
  replaceClipText,
  isDraftOutdated,
  parseClipItems,
  revertClipTextToExtracted,
  toStoredClipItems,
  type ClipItem,
  type ClipTextDraft,
} from "./model/clip";
export { COPY_SEPS, isCopySepId, type CopySepId } from "./model/separator";
