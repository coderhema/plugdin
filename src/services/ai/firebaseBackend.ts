import type { DeviceInfo, GenerateOptions, Generated, ModelBackend } from './backend';
import type { FirebaseConfig } from './config';
import type { DeviceStatus, Origin } from './types';

type LanguageModelGlobal = { availability(options?: object): Promise<string> };
declare const LanguageModel: LanguageModelGlobal | undefined;

declare global {
  interface Window {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  }
}

type AiModule = typeof import('firebase/ai');
type Model = ReturnType<AiModule['getGenerativeModel']>;

interface Models {
  ai: AiModule;
  /** PREFER_ON_DEVICE with cloud fallback. Used when policy allows the cloud as a safety net. */
  hybrid: Model;
  /** ONLY_ON_DEVICE. Never leaves the machine. */
  deviceOnly: Model;
  /** ONLY_IN_CLOUD. Used for jobs the router sent to the cloud after consent. */
  cloudOnly: Model;
}

/**
 * Firebase AI Logic hybrid inference (web SDK). All inference goes through Firebase AI Logic; App Check
 * (reCAPTCHA Enterprise) is initialised before the first model call. Heavy imports are lazy so the
 * demo build stays small.
 */
export class FirebaseBackend implements ModelBackend {
  readonly label = 'Firebase AI Logic';
  private models: Promise<Models> | null = null;

  constructor(private readonly cfg: FirebaseConfig) {}

  private init(): Promise<Models> {
    if (!this.models) {
      this.models = (async () => {
        const [appMod, checkMod, ai] = await Promise.all([
          import('firebase/app'),
          import('firebase/app-check'),
          import('firebase/ai'),
        ]);
        const app =
          appMod.getApps()[0] ??
          appMod.initializeApp({
            apiKey: this.cfg.apiKey,
            authDomain: this.cfg.authDomain,
            projectId: this.cfg.projectId,
            appId: this.cfg.appId,
          });
        // App Check is optional. Without a reCAPTCHA site key (and no debug token) it is skipped and calls go
        // out unattested. That only works while the Firebase project does not enforce App Check.
        const local = ['localhost', '127.0.0.1'].includes(location.hostname);
        // Debug tokens are for local development only. A token baked into a deployed bundle would be public.
        if (this.cfg.appCheckDebugToken && local) {
          window.FIREBASE_APPCHECK_DEBUG_TOKEN =
            this.cfg.appCheckDebugToken === 'true' ? true : this.cfg.appCheckDebugToken;
        }
        if (this.cfg.recaptchaSiteKey || (this.cfg.appCheckDebugToken && local)) {
          checkMod.initializeAppCheck(app, {
            provider: new checkMod.ReCaptchaEnterpriseProvider(this.cfg.recaptchaSiteKey || 'debug-only'),
            isTokenAutoRefreshEnabled: true,
          });
        }
        const fb = ai.getAI(app, { backend: new ai.GoogleAIBackend() });
        const inCloudParams = {
          model: this.cfg.cloudModel,
          generationConfig: {
            maxOutputTokens: 512,
          },
        };
        return {
          ai,
          hybrid: ai.getGenerativeModel(fb, { mode: ai.InferenceMode.PREFER_ON_DEVICE, inCloudParams }),
          deviceOnly: ai.getGenerativeModel(fb, { mode: ai.InferenceMode.ONLY_ON_DEVICE }),
          cloudOnly: ai.getGenerativeModel(fb, { mode: ai.InferenceMode.ONLY_IN_CLOUD, inCloudParams }),
        };
      })();
    }
    return this.models;
  }

  async warmup(): Promise<void> {
    await this.init();
  }

  async device(): Promise<DeviceInfo> {
    if (typeof LanguageModel === 'undefined') {
      return { status: 'unavailable', detail: 'unavailable in this browser — cloud only, asks first' };
    }
    let raw: string;
    try {
      raw = await LanguageModel.availability();
    } catch {
      return { status: 'unavailable', detail: 'unavailable in this browser — cloud only, asks first' };
    }
    const map: Record<string, DeviceStatus> = {
      available: 'ready',
      downloadable: 'downloadable',
      downloading: 'downloading',
      unavailable: 'unavailable',
    };
    const status = map[raw] ?? 'unavailable';
    const detail: Record<DeviceStatus, string> = {
      ready: 'Gemini Nano ready',
      downloadable: 'model not downloaded yet',
      downloading: 'downloading…',
      unavailable: 'unavailable in this browser — cloud only, asks first',
    };
    return { status, detail: detail[status] };
  }

  async prepareDevice(onProgress: (pct: number) => void): Promise<void> {
    const { hybrid } = await this.init();
    await hybrid.initializeDeviceModel((fraction: number) => onProgress(Math.round(fraction * 100)));
  }

  async generate(prompt: string, opts: GenerateOptions): Promise<Generated> {
    const m = await this.init();
    const model = opts.origin === 'cloud' ? m.cloudOnly : opts.cloudFallbackAllowed ? m.hybrid : m.deviceOnly;
    const originOf = (src: unknown): Origin => (src === m.ai.InferenceSource.ON_DEVICE ? 'on_device' : 'cloud');
    try {
      const result = await model.generateContentStream(prompt);
      let text = '';
      for await (const chunk of result.stream) {
        if (opts.signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
        const t = chunk.text();
        if (t) {
          text += t;
          opts.onToken(t);
        }
      }
      const final = await result.response;
      return { text: text || final.text(), origin: originOf(final.inferenceSource) };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      if (opts.signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
      // Streaming is not available everywhere (notably some on-device paths). Retry once without streaming.
      try {
        const { response } = await model.generateContent(prompt);
        const text = response.text();
        opts.onToken(text);
        return { text, origin: originOf(response.inferenceSource) };
      } catch (err2) {
        throw friendly(err2 ?? err);
      }
    }
  }
}

/** Turn what the real SDK throws into one honest sentence for the person using the app. */
export function friendly(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/USER_PROJECT_DENIED|SERVICE_DISABLED|has not been used in project|serviceusage|generativelanguage/i.test(msg)) {
    return new Error(
      'Firebase AI Logic is not switched on for this project yet. In the Firebase console open Build > AI Logic, press Get started, and choose the Gemini Developer API. Then try again in a minute.'
    );
  }
  if (/api.?key.*(not valid|invalid|expired)|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|referer|referrer/i.test(msg)) {
    return new Error('Google rejected the web API key. Check it is the key of this Firebase web app and, if you restricted it, that this address and the Firebase AI Logic API are allowed.');
  }
  if (/app.?check|appcheck|token is invalid|UNAUTHENTICATED/i.test(msg)) {
    return new Error(
      'App Check could not vouch for this site. In the Firebase console open App Check > Apps, register the web app with reCAPTCHA Enterprise and your site key, and make sure this domain is allowed on the key. On localhost, register the debug token too.'
    );
  }
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) {
    return new Error('The cloud model is at its free-tier limit. Wait a minute and try again, or narrow the question so it runs on this device.');
  }
  if (/network|fetch.*fail|offline|Failed to fetch/i.test(msg) && !/\[\d{3}\]/.test(msg)) {
    return new Error('Could not reach the cloud model. Check your connection, or narrow the question so it runs on this device.');
  }
  if (/permission|403|PERMISSION_DENIED/i.test(msg)) {
    return new Error(`Firebase refused the request (403). ${msg.replace(/^.*?\]:?\s*/, '').slice(0, 160)}`);
  }
  return new Error(`The model could not answer. ${msg.slice(0, 160)}`);
}
