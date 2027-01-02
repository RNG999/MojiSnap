import { fromMaybe, just, nothing, ok, type Maybe, type Result } from "../../../../shared/model";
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

async function loadAndParseWithSelfHeal<T>(
  asset: OcrAssetSpec,
  parse: (text: string) => Result<T, string>,
  env: FetchResourceEnv,
): Promise<T> {
  const first = parse(await loadOpfsText(asset, ignoreRatio, env));
  if (first.ok) {
    return first.value;
  }
  await removeOpfsEntry(asset.file, env);
  const second = parse(await loadOpfsText(asset, ignoreRatio, env));
  if (second.ok) {
    return second.value;
  }
  throw new Error(second.error);
}

export async function ensureVocab(vocab: VocabCache, env: FetchResourceEnv): Promise<void> {
  if (vocab.classNames.kind === "nothing") {
    vocab.classNames = just(
      await loadAndParseWithSelfHeal(NDLOCR_ASSETS.ndlYaml, (text) => ok(parseNdlYaml(text)), env),
    );
  }
  if (vocab.charset.kind === "nothing") {
    vocab.charset = just(
      await loadAndParseWithSelfHeal(NDLOCR_ASSETS.mojiYaml, parseMojiYaml, env),
    );
  }
}
