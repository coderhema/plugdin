import type { DeviceStatus, Origin } from './types';

export interface DeviceInfo {
  status: DeviceStatus;
  progress?: number;
  detail: string;
}

export interface GenerateOptions {
  /** Where the router decided this job should run. */
  origin: Origin;
  /** True when the on-device attempt may quietly fall back to the cloud (policy allows it). */
  cloudFallbackAllowed: boolean;
  onToken: (t: string) => void;
  signal?: AbortSignal;
}

export interface Generated {
  text: string;
  /** Where it really ran, as reported by the SDK (not assumed from the route). */
  origin: Origin;
}

/** One model, one prompt, tokens streamed. Swappable: Firebase AI Logic for real, extractive for checks. */
export interface ModelBackend {
  readonly label: string;
  device(): Promise<DeviceInfo>;
  /** Initialise the SDK / model client in the background. */
  warmup(): Promise<void>;
  prepareDevice(onProgress: (pct: number) => void): Promise<void>;
  generate(prompt: string, opts: GenerateOptions): Promise<Generated>;
}
