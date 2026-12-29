import { fromUndefined, type Maybe } from "../../../../shared/model";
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
  parse: (text: string) => T,
  env?: FetchResourceEnv,
): Promise<T> {
  const text = await getOpfsText(asset, undefined, env);
  try {
    return parse(text);
  } catch {
    await removeOpfsEntry(asset.file);
    const freshText = await getOpfsText(asset, undefined, env);
    return parse(freshText);
  }
}

export async function ensureConfigs(env?: FetchResourceEnv): Promise<void> {
  if (!classNames) {
    classNames = await loadAndParseWithSelfHeal(NDLOCR_ASSETS.ndlYaml, parseNdlYaml, env);
  }
  if (!charset) {
    charset = await loadAndParseWithSelfHeal(NDLOCR_ASSETS.mojiYaml, parseMojiYaml, env);
  }
}
