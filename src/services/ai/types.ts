export type Origin = 'on_device' | 'cloud';
export type DeviceStatus = 'ready' | 'downloadable' | 'downloading' | 'unavailable';
export type Sensitivity = 'open' | 'internal' | 'confidential';
export type RoutingMode = 'device_first' | 'always_cloud' | 'device_only';

export interface Source {
  docId: string;
  docName: string;
  locator: string;
  excerpt: string;
} // locator e.g. "p. 4" or "row 12"

export interface RouteDecision {
  origin: Origin;
  reason: string;
  estTokens: number;
  docsTouched: number;
  pagesTouched?: number;
  blocked?: 'private_mode_too_big' | 'confidential_needs_cloud' | 'device_unavailable';
  needsConsent?: boolean;
}

export interface AskRequest {
  question: string;
  privateMode: boolean;
  history: { role: 'user' | 'assistant'; text: string }[];
  mentionedDocIds?: string[];
}

export interface AskResult {
  decision: RouteDecision;
  answer: string;
  sources: Source[];
  durationMs: number;
  /** Milliseconds until the first streamed token (or the full instant reply). */
  ttftMs?: number;
}

export interface Policy {
  mode: RoutingMode;
  cloudAbovePages: number;
  cloudAboveDocs: number;
  neverCloudConfidential: true;
  askBeforeCloud: boolean;
}

/** 'live' = Firebase AI Logic. 'demo' = scripted sample data, no model. 'extractive' = real retrieval, no model (dev check). */
export type EngineMode = 'live' | 'demo' | 'extractive';

export interface AiService {
  readonly mode: EngineMode;
  /** Short human label, e.g. "Firebase AI Logic" or "Demo data". */
  readonly engineLabel: string;
  getDeviceStatus(): Promise<{ status: DeviceStatus; progress?: number; detail: string }>;
  /** Load the SDK, local index and (for Firebase) the model client so the first question is not a cold start. */
  warmup(): Promise<void>;
  prepareDevice(onProgress: (pct: number) => void): Promise<void>;
  planRoute(req: AskRequest, policy: Policy): Promise<RouteDecision>; // no model call: decides where it WOULD run
  ask(
    req: AskRequest,
    policy: Policy,
    opts: { onToken: (t: string) => void; allowCloudOnce?: boolean; signal?: AbortSignal }
  ): Promise<AskResult>;
  draftToneSample(tone: 'plain' | 'formal' | 'warm', rules: string[]): Promise<string>; // for the wizard live preview
  runTool(
    toolName: string,
    args: unknown,
    meta?: { handlerType: 'knowledge' | 'webhook'; webhookUrl?: string }
  ): Promise<{ origin: Origin; output: unknown; durationMs: number }>;
}
