import type { ClipId, HistoryItem } from "../model";

export const SAMPLE_PARAGRAPHS = [
  "活字の組み版では、行末の折り返しは紙面の幅によって決まる。文章の論理的な切れ目ではない。",
  "だからこそ、画面上の文字列を写し取るときは、単なる文字認識だけでなく段組みや字下げの構造まで読み解く必要がある。",
  "手元のブラウザだけで完結する推論なら、引用したい一節を外部へ送ることなく静かに記録できる。",
] as const;

const NOW = Date.now();
const OFFSETS_MS = [120_000, 60_000, 10_000] as const;

export const SAMPLE_CLIPS: readonly HistoryItem[] = SAMPLE_PARAGRAPHS.map((text, idx) => ({
  id: `clip-${idx + 1}` as ClipId,
  text,
  thumb: "",
  createdAt: NOW - (OFFSETS_MS[idx] ?? 5_000),
}));

export const JOINED_SAMPLE_CHARS = `${SAMPLE_PARAGRAPHS[0]}\n\n${SAMPLE_PARAGRAPHS[1]}`.length;
