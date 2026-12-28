import { NDLOCR_ASSETS } from "../config/assets";
import { parseMojiYaml, parseNdlYaml } from "../lib/yaml-parser";
import { getOpfsText, removeOpfsEntry, type FetchResourceEnv } from "./model-cache";

let classNames: Map<number, string> | null = null;
let charset: string[] | null = null;

export function getClassNames(): Map<number, string> | null {
  return classNames;
}

export function getCharset(): readonly string[] {
  return charset ?? [];
}

async function loadAndParseWithSelfHeal<T>(
  file: string,
  urls: readonly string[],
  parse: (text: string) => T,
  env?: FetchResourceEnv,
): Promise<T> {
  const text = await getOpfsText(file, urls, undefined, env);
  try {
    return parse(text);
  } catch {
    // 破損キャッシュを破棄して 1 回だけ再取得を試みる
    await removeOpfsEntry(file);
    const freshText = await getOpfsText(file, urls, undefined, env);
    return parse(freshText);
  }
}

export async function ensureConfigs(env?: FetchResourceEnv): Promise<void> {
  if (!classNames) {
    classNames = await loadAndParseWithSelfHeal(
      NDLOCR_ASSETS.ndlYaml.file,
      NDLOCR_ASSETS.ndlYaml.urls,
      parseNdlYaml,
      env,
    );
  }
  if (!charset) {
    charset = await loadAndParseWithSelfHeal(
      NDLOCR_ASSETS.mojiYaml.file,
      NDLOCR_ASSETS.mojiYaml.urls,
      parseMojiYaml,
      env,
    );
  }
}
