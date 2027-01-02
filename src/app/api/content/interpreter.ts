import {
  copyOnPage,
  createId,
  safeStorageLocalGet,
  safeStorageLocalSet,
  safeStorageSessionGet,
  type ClipboardPage,
  type IdSource,
  type StorageAreas,
} from "../../../shared/api";
import { asJobId, type AsyncHandler, type NeedsOf } from "../../../shared/model";
import type { ContentSignature } from "../../../pages/content";
import { contentToBackground } from "../../../entities/messaging";
import { replyToCall, type NeedsCalls } from "../calls";
import { askChannel, tellChannel } from "../channels";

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

export interface ContentDomHandles {
  readonly focusSearch: () => void;
  readonly blurActive: () => void;
  readonly scrollClipAtCursorIntoView: (behavior: ScrollBehavior) => void;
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
    scrollClipAtCursorIntoView: (behavior) => {
      shadow.querySelector<HTMLElement>('[data-cursor="true"]')?.scrollIntoView({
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
  ReadLocalExtensionStorage: ({ keys }, { chrome }: NeedsChrome<StorageAreas>) =>
    safeStorageLocalGet(chrome, [...keys]),
  ReadSessionExtensionStorage: ({ key }, { chrome }: NeedsChrome<StorageAreas>) =>
    safeStorageSessionGet(chrome, key),
  WriteLocalExtensionStorage: ({ items }, { chrome }: NeedsChrome<StorageAreas>) => {
    safeStorageLocalSet(chrome, items);
  },
  WaitForAnimationFrame: ({ withinMs }, { window }: NeedsWindow<Timers>) =>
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
  "clipboard:write": askBackground,
  "ocr:warm": tellBackground,
  "ocr:cancel": tellBackground,
  "clips:delete": tellBackground,
  "clips:edit": tellBackground,
  "clips:revertToExtracted": tellBackground,
  "clips:clear": tellBackground,
  CopyText: ({ text }, page: ClipboardPage) => copyOnPage(page, text),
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
  FocusClipSearch: (_op, { dom }: NeedsDom) => {
    dom.focusSearch();
  },
  BlurClipSearch: (_op, { dom }: NeedsDom) => {
    dom.blurActive();
  },
  ReadReducedMotion: (_op, { window }: NeedsWindow<MotionPreference>) =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  ScrollToClipAtCursor: ({ behavior }, { window, dom }: NeedsWindow<Timers> & NeedsDom) =>
    new Promise<undefined>((resolve) => {
      window.requestAnimationFrame(() => {
        dom.scrollClipAtCursorIntoView(behavior);
        resolve(undefined);
      });
    }),
  Reply: (reply, env: NeedsCalls) => {
    replyToCall(env, reply);
  },
} as const satisfies AsyncHandler<ContentSignature, never>;

export type ContentEnv = NeedsOf<typeof contentHandlers>;
