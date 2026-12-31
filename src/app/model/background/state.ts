import {
  nothing,
  type JobId,
  type Maybe,
  type Ratio,
  type SafeImageDataUrl,
} from "../../../shared/model";

export interface BackgroundJob {
  readonly id: JobId;
  readonly tabId: Maybe<number>;
  readonly status: string;
  readonly progress: Ratio;
  readonly thumb: Maybe<SafeImageDataUrl>;
  readonly cancelled: boolean;
}

export interface BackgroundModel {
  readonly jobs: Readonly<Record<string, BackgroundJob>>;
  readonly overlayTabId: Maybe<number>;
}

export const INITIAL_BACKGROUND_MODEL: BackgroundModel = {
  jobs: {},
  overlayTabId: nothing(),
};
