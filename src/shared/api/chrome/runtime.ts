export function isExtensionContextValid(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

export function isContextInvalidatedError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes("Extension context invalidated");
}

export function safeSendRuntimeMessage<Msg>(msg: Msg): void {
  if (!isExtensionContextValid()) {
    return;
  }
  try {
    void chrome.runtime.sendMessage(msg).catch(() => {});
  } catch {
    // 拡張機能の更新・リロードでコンテキストが無効化された場合は無視
  }
}
