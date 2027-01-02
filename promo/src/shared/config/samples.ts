import { nothing } from "../lib";
import type { ClipId, ClipItem } from "../model";

export const SAMPLE_BOOK_TITLE = "第二章　道具の輪郭";

export const SAMPLE_PARAGRAPHS = [
  "良い道具には、使っていることを忘れさせる静けさがある。思考の速度を邪魔せず、ただ手の延長としてそこにある。",
  "本を読んでいて心に残った一節を書き留めるときも、その余韻が消えないうちに、そっと手元へ移せたらそれでいい。",
  "ページをまたいで続く言葉であっても、途切れることなく自分のノートに収まったとき、読書ははじめて自分の思索へと変わる。",
] as const;

const NOW = Date.now();
const OFFSETS_MS = [120_000, 60_000, 10_000] as const;

export const SAMPLE_CLIPS: readonly ClipItem[] = SAMPLE_PARAGRAPHS.map((text, idx) => ({
  id: `clip-${idx + 1}` as ClipId,
  text,
  thumb: nothing(),
  createdAt: NOW - (OFFSETS_MS[idx] ?? 5_000),
  extractedText: nothing(),
}));

export const JOINED_SAMPLE_CHARS = `${SAMPLE_PARAGRAPHS[1]}\n\n${SAMPLE_PARAGRAPHS[2]}`.length;
