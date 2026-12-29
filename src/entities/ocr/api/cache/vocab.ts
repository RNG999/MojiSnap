import { fromUndefined, ok, type Maybe, type Result } from "../../../../shared/model";
import { NDLOCR_ASSETS, type OcrAssetSpec } from "../../config/assets";
import { parseMojiYaml, parseNdlYaml } from "../../lib/yaml/parse";
import { getOpfsText, removeOpfsEntry, type FetchResourceEnv } from "./opfs";

let classNames: ReadonlyMap<number, string> | undefined;
let charset: readonly string[] | undefined;

export function getClassNames(): Maybe<ReadonlyMap<number, string>> {
  return fromUndefined(classNames);
}

export function getCharset(): readonly string[] {
  return charset ?? [];
}

async function loadAndParseWithSelfHeal<T>(
  asset: OcrAssetSpec,
  parse: (text: string) => Result<T, string>,
  env?: FetchResourceEnv,
): Promise<T> {
  const first = parse(await getOpfsText(asset, undefined, env));
  if (first.ok) {
    return first.value;
  }
  await removeOpfsEntry(asset.file);
  const second = parse(await getOpfsText(asset, undefined, env));
  if (second.ok) {
    return second.value;
  }
  throw new Error(second.error);
}

export async function ensureVocab(env?: FetchResourceEnv): Promise<void> {
  if (!classNames) {
    classNames = await loadAndParseWithSelfHeal(
      NDLOCR_ASSETS.ndlYaml,
      (text) => ok(parseNdlYaml(text)),
      env,
    );
  }
  if (!charset) {
    charset = await loadAndParseWithSelfHeal(NDLOCR_ASSETS.mojiYaml, parseMojiYaml, env);
  }
}
