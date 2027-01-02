import { isExtensionContextValid } from "./sender";

type StorageChangeListener = (
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string,
) => void;

interface StorageChanges {
  readonly addListener: (listener: StorageChangeListener) => void;
  readonly removeListener: (listener: StorageChangeListener) => void;
}

export function subscribeStorageChanges(
  runtime: { readonly id: string },
  storageChanges: StorageChanges,
  listener: StorageChangeListener,
): () => void {
  if (!isExtensionContextValid(runtime)) {
    return () => {};
  }
  try {
    storageChanges.addListener(listener);
  } catch {
    return () => {};
  }
  return () => {
    try {
      storageChanges.removeListener(listener);
    } catch {
      // コンテキスト無効化済み
    }
  };
}
