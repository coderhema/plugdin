export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  recaptchaSiteKey: string;
  appCheckDebugToken: string;
  cloudModel: string;
}

export function readFirebaseConfig(): FirebaseConfig | null {
  // Static `import.meta.env.X` reads on purpose: the bundler can then drop the debug token from production builds.
  const cfg = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
    recaptchaSiteKey: import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ?? '',
    // A debug token must never ship in a deployed bundle: it is only read by the dev server.
    appCheckDebugToken: import.meta.env.DEV ? (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN ?? '') : '',
    cloudModel: import.meta.env.VITE_CLOUD_MODEL || 'gemini-3.5-flash-lite',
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
