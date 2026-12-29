export {
  filterClips,
  findMatchSpans,
  getVisibleClips,
  matchesSearchQuery,
  mergeSpans,
  normalizeSearchUnit,
  sliceHighlightSegments,
  tokenizeSearchQuery,
  type HighlightSegment,
  type TextSpan,
} from "./lib/search";
export { formatSnippetParts, type SnippetParts } from "./lib/snippet";
export { parseClipItems, type ClipItem } from "./model/clip";
export { COPY_SEPS, isCopySepId, type CopySepId } from "./model/separator";
