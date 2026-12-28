import { just, nothing, type Maybe } from "../../model";
import { isExtensionContextValid } from "./runtime";

type StorageChangeListener = (
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string,
) => void;

export async function safeStorageLocalGet(
  keys: string | readonly string[],
): Promise<Maybe<Record<string, unknown>>> {
  if (!isExtensionContextValid()) {
    return nothing();
  }
  try {
    const items = await chrome.storage.local.get(typeof keys === "string" ? keys : [...keys]);
    return just(items);
  } catch {
    return nothing();
  }
}

export function safeStorageLocalSet(items: Record<string, unknown>): void {
  if (!isExtensionContextValid()) {
    return;
  }
  try {
    void chrome.storage.local.set(items).catch(() => {});
  } catch {
    // 拡張機能の更新・リロードでコンテキストが無効化された場合は無視
  }
}

export async function safeStorageSessionGet(
  keys: string | readonly string[],
): Promise<Maybe<Record<string, unknown>>> {
  if (!isExtensionContextValid()) {
    return nothing();
  }
  try {
    const items = await chrome.storage.session.get(typeof keys === "string" ? keys : [...keys]);
    return just(items);
  } catch {
    return nothing();
  }
}

export function subscribeStorageChanges(listener: StorageChangeListener): () => void {
  if (!isExtensionContextValid()) {
    return () => {};
  }
  try {
    chrome.storage.onChanged.addListener(listener);
  } catch {
    return () => {};
  }
  return () => {
    try {
      chrome.storage.onChanged.removeListener(listener);
    } catch {
      // コンテキスト無効化済み
    }
  };
}
