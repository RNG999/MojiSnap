import {
  copyText,
  createId,
  safeStorageLocalGet,
  safeStorageLocalSet,
  safeStorageSessionGet,
  type ClipboardPage,
  type IdSource,
  type RuntimeMessaging,
  type StorageAreas,
} from "../../../shared/api";
import { asJobId, maybe, type AsyncHandler, type NeedsOf } from "../../../shared/model";
import type { ContentSignature } from "../../../pages/content";
import {
  contentToBackground,
  type ContentToBackgroundMsg,
  type ContentToBackgroundSignature,
} from "../../../entities/messaging";
import { replyToCall, type NeedsCalls } from "../calls";
import { askChannel, sendMsg, tellChannel } from "../channels";

interface Timers {
  readonly setTimeout: (handler: () => void, ms: number) => number;
  readonly clearTimeout: (timer: number) => void;
  readonly requestAnimationFrame: (callback: () => void) => number;
}

interface Viewport {
  readonly innerWidth: number;
  readonly innerHeight: number;
}

interface Clock {
  readonly Date: { readonly now: () => number };
}

interface MotionPreference {
  readonly matchMedia: (query: string) => { readonly matches: boolean };
}

function copyViaBackground(
  chrome: RuntimeMessaging<ContentToBackgroundMsg>,
  text: string,
): Promise<boolean> {
  return sendMsg<ContentToBackgroundSignature, "clipboard:write">(contentToBackground, chrome, {
    kind: "clipboard:write",
    text,
  }).then((response) => maybe(false, ({ ok: copied }) => copied, response));
}

export interface ContentDomHandles {
  readonly focusSearch: () => void;
  readonly blurActive: () => void;
  readonly scrollFocusedIntoView: (behavior: ScrollBehavior) => void;
}

export function createShadowDomHandles(shadow: ShadowRoot): ContentDomHandles {
  return {
    focusSearch: () => {
      shadow.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    },
    blurActive: () => {
      if (shadow.activeElement instanceof HTMLElement) {
        shadow.activeElement.blur();
      }
    },
    scrollFocusedIntoView: (behavior) => {
      shadow.querySelector<HTMLElement>('[data-focused="true"]')?.scrollIntoView({
        block: "nearest",
        behavior,
      });
    },
  };
}

interface PendingSleep {
  readonly timer: number;
  readonly cancel: () => void;
}

type Sleeps = Map<string, readonly PendingSleep[]>;

interface NeedsChrome<Api> {
  readonly chrome: Api;
}

interface NeedsWindow<Api> {
  readonly window: Api;
}

interface NeedsSleeps {
  readonly sleeps: Sleeps;
}

interface NeedsDom {
  readonly dom: ContentDomHandles;
}

function forget(sleeps: Sleeps, scope: string, pending: PendingSleep): void {
  const rest = (sleeps.get(scope) ?? []).filter((other) => other !== pending);
  if (rest.length > 0) {
    sleeps.set(scope, rest);
  } else {
    sleeps.delete(scope);
  }
}

const askBackground = askChannel(contentToBackground);
const tellBackground = tellChannel(contentToBackground);

export const contentHandlers = {
  ReadLocalStorage: ({ keys }, { chrome }: NeedsChrome<StorageAreas>) =>
    safeStorageLocalGet(chrome, [...keys]),
  ReadSessionStorage: ({ key }, { chrome }: NeedsChrome<StorageAreas>) =>
    safeStorageSessionGet(chrome, key),
  WriteLocalStorage: ({ items }, { chrome }: NeedsChrome<StorageAreas>) => {
    safeStorageLocalSet(chrome, items);
  },
  WaitForFrame: ({ withinMs }, { window }: NeedsWindow<Timers>) =>
    new Promise<"arrived" | "timedOut">((resolve) => {
      const timer = window.setTimeout(() => resolve("timedOut"), withinMs);
      window.requestAnimationFrame(() => {
        window.clearTimeout(timer);
        resolve("arrived");
      });
    }),
  CreateJobId: (_op, source: IdSource) => asJobId(createId(source)),
  ReadViewportSize: (_op, { window }: NeedsWindow<Viewport>) => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }),
  ReadNow: (_op, { Date }: Clock) => Date.now(),
  "ocr:capture": askBackground,
  "ocr:warm": tellBackground,
  "ocr:cancel": tellBackground,
  "clips:delete": tellBackground,
  "clips:clear": tellBackground,
  CopyText: (
    { text },
    page: ClipboardPage & NeedsChrome<RuntimeMessaging<ContentToBackgroundMsg>>,
  ) => copyText(page, text, (fallbackText) => copyViaBackground(page.chrome, fallbackText)),
  Sleep: ({ ms, scope }, { window, sleeps }: NeedsWindow<Timers> & NeedsSleeps) =>
    new Promise<"elapsed" | "cancelled">((resolve) => {
      const pending: PendingSleep = {
        timer: window.setTimeout(() => {
          forget(sleeps, scope, pending);
          resolve("elapsed");
        }, ms),
        cancel: () => resolve("cancelled"),
      };
      sleeps.set(scope, [...(sleeps.get(scope) ?? []), pending]);
    }),
  CancelSleeps: ({ scope }, { window, sleeps }: NeedsWindow<Timers> & NeedsSleeps) => {
    for (const pending of sleeps.get(scope) ?? []) {
      window.clearTimeout(pending.timer);
      pending.cancel();
    }
    sleeps.delete(scope);
  },
  FocusClipboardSearch: (_op, { dom }: NeedsDom) => {
    dom.focusSearch();
  },
  BlurClipboardSearch: (_op, { dom }: NeedsDom) => {
    dom.blurActive();
  },
  ReadReducedMotion: (_op, { window }: NeedsWindow<MotionPreference>) =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  ScrollFocusedClip: ({ behavior }, { window, dom }: NeedsWindow<Timers> & NeedsDom) =>
    new Promise<undefined>((resolve) => {
      window.requestAnimationFrame(() => {
        dom.scrollFocusedIntoView(behavior);
        resolve(undefined);
      });
    }),
  Reply: (reply, env: NeedsCalls) => {
    replyToCall(env, reply);
  },
} satisfies AsyncHandler<ContentSignature, never>;

export type ContentEnv = NeedsOf<typeof contentHandlers>;
