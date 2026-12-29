export {
  buildSearchSnippet,
  filterClips,
  findMatchSpans,
  matchesSearchQuery,
  mergeSpans,
  normalizeSearchUnit,
  sliceHighlightSegments,
  tokenizeSearchQuery,
  type HighlightSegment,
  type SearchSnippet,
  type TextSpan,
} from "./lib/search";
export { formatSnippetParts, type SnippetParts } from "./lib/snippet";
export { parseClipItems, type ClipItem } from "./model/clip";
export { COPY_SEPS, isCopySepId, type CopySepId } from "./model/separator";
