export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  recaptchaSiteKey: string;
  appCheckDebugToken: string;
  cloudModel: string;
}

const env = import.meta.env as Record<string, string | undefined>;

export function readFirebaseConfig(): FirebaseConfig | null {
  const cfg = {
    apiKey: env.VITE_FIREBASE_API_KEY ?? '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
    appId: env.VITE_FIREBASE_APP_ID ?? '',
    recaptchaSiteKey: env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ?? '',
    appCheckDebugToken: env.VITE_APPCHECK_DEBUG_TOKEN ?? '',
    cloudModel: env.VITE_CLOUD_MODEL || 'gemini-3.5-flash-lite',
  };
  // App Check is optional here: without a site key the app still runs, just without attestation.
  const complete = cfg.apiKey && cfg.projectId && cfg.appId;
  return complete ? cfg : null;
}

export function queryFlag(name: string): string | null {
  if (typeof window === 'undefined') return null;
  const direct = new URLSearchParams(window.location.search).get(name);
  if (direct) return direct;
  const h = window.location.hash;
  return h.includes('?') ? new URLSearchParams(h.slice(h.indexOf('?'))).get(name) : null;
}
