import { just, nothing, type Maybe } from "../../model";
import { isRuntimeValid, type RuntimeIdentity } from "./runtime";

type Get = (keys: string | string[]) => Promise<Record<string, unknown>>;
type Set = (items: Record<string, unknown>) => Promise<void>;

export type StorageAreas = RuntimeIdentity & {
  readonly storage: {
    readonly local: { readonly get: Get; readonly set: Set };
    readonly session: { readonly get: Get };
  };
};

export async function safeStorageLocalGet(
  chrome: StorageAreas,
  keys: string | readonly string[],
): Promise<Maybe<Record<string, unknown>>> {
  if (!isRuntimeValid(chrome)) {
    return nothing();
  }
  try {
    const items = await chrome.storage.local.get(typeof keys === "string" ? keys : [...keys]);
    return just(items);
  } catch {
    return nothing();
  }
}

export function safeStorageLocalSet(chrome: StorageAreas, items: Record<string, unknown>): void {
  if (!isRuntimeValid(chrome)) {
    return;
  }
  try {
    void chrome.storage.local.set(items).catch(() => {});
  } catch {
    // 拡張機能の更新・リロードでコンテキストが無効化された場合は無視
  }
}

export async function safeStorageSessionGet(
  chrome: StorageAreas,
  keys: string | readonly string[],
): Promise<Maybe<Record<string, unknown>>> {
  if (!isRuntimeValid(chrome)) {
    return nothing();
  }
  try {
    const items = await chrome.storage.session.get(typeof keys === "string" ? keys : [...keys]);
    return just(items);
  } catch {
    return nothing();
  }
}
