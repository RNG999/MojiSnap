interface RuntimeOf<Members> {
  readonly runtime: Members;
}

export type RuntimeIdentity = RuntimeOf<{ readonly id: string }>;

export type RuntimeMessaging<Msg> = RuntimeOf<{
  readonly id: string;
  readonly sendMessage: (message: Msg) => Promise<unknown>;
}>;

export function isRuntimeValid(chrome: RuntimeIdentity): boolean {
  try {
    return Boolean(chrome.runtime.id);
  } catch {
    return false;
  }
}

export function safeSendRuntimeMessage<Msg>(chrome: RuntimeMessaging<Msg>, msg: Msg): void {
  if (!isRuntimeValid(chrome)) {
    return;
  }
  try {
    void chrome.runtime.sendMessage(msg).catch(() => {});
  } catch {
    // 拡張機能の更新・リロードでコンテキストが無効化された場合は無視
  }
}
