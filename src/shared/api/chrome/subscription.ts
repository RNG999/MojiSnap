import { isExtensionContextValid } from "./sender";

type StorageChangeListener = (
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string,
) => void;

export function subscribeStorageChanges(
  runtime: { readonly id: string },
  listener: StorageChangeListener,
): () => void {
  if (!isExtensionContextValid(runtime)) {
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
