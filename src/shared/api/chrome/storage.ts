import { isExtensionContextValid } from "./runtime";

type StorageChangeListener = (
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string,
) => void;

export async function safeStorageLocalGet(
  keys: string | readonly string[],
): Promise<Record<string, unknown> | undefined> {
  if (!isExtensionContextValid()) {
    return undefined;
  }
  try {
    return await chrome.storage.local.get(keys);
  } catch {
    return undefined;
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
): Promise<Record<string, unknown> | undefined> {
  if (!isExtensionContextValid()) {
    return undefined;
  }
  try {
    return await chrome.storage.session.get(keys);
  } catch {
    return undefined;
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
