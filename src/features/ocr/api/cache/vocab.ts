import type { OcrStepFailure } from "../../../../entities/ocr";
import {
  err,
  fromMaybe,
  just,
  nothing,
  ok,
  type Maybe,
  type Result,
} from "../../../../shared/model";
import { NDLOCR_ASSETS, type OcrAssetSpec } from "../../config/assets";
import { parseMojiYaml } from "../../lib/yaml/moji";
import { parseNdlYaml } from "../../lib/yaml/ndl";
import { loadOpfsText, removeOpfsEntry, type FetchResourceEnv } from "./opfs";

export interface VocabCache {
  classNames: Maybe<ReadonlyMap<number, string>>;
  charset: Maybe<readonly string[]>;
}

export function createVocabCache(): VocabCache {
  return { classNames: nothing(), charset: nothing() };
}

export function getCharset(vocab: VocabCache): readonly string[] {
  return fromMaybe(vocab.charset, []);
}

/** 語彙ファイルは小さいので、取得の進み具合は伝えない。 */
function ignoreRatio(): void {}

async function loadAndParse<T>(
  asset: OcrAssetSpec,
  parse: (text: string) => Result<T, string>,
  env: FetchResourceEnv,
): Promise<Result<T, OcrStepFailure>> {
  const text = await loadOpfsText(asset, ignoreRatio, env);
  if (!text.ok) {
    return text;
  }
  const parsed = parse(text.value);
  return parsed.ok ? parsed : err({ kind: "failed", message: parsed.error });
}

/** A cached file that does not parse is removed and fetched once more. */
async function loadAndParseWithSelfHeal<T>(
  asset: OcrAssetSpec,
  parse: (text: string) => Result<T, string>,
  env: FetchResourceEnv,
): Promise<Result<T, OcrStepFailure>> {
  const first = await loadAndParse(asset, parse, env);
  if (first.ok || first.error.kind === "assetUnavailable") {
    return first;
  }
  await removeOpfsEntry(asset.file, env);
  return loadAndParse(asset, parse, env);
}

export async function ensureVocab(
  vocab: VocabCache,
  env: FetchResourceEnv,
): Promise<Result<undefined, OcrStepFailure>> {
  if (vocab.classNames.kind === "nothing") {
    const classNames = await loadAndParseWithSelfHeal(
      NDLOCR_ASSETS.ndlYaml,
      (text) => ok(parseNdlYaml(text)),
      env,
    );
    if (!classNames.ok) {
      return classNames;
    }
    vocab.classNames = just(classNames.value);
  }
  if (vocab.charset.kind === "nothing") {
    const charset = await loadAndParseWithSelfHeal(NDLOCR_ASSETS.mojiYaml, parseMojiYaml, env);
    if (!charset.ok) {
      return charset;
    }
    vocab.charset = just(charset.value);
  }
  return ok(undefined);
}
