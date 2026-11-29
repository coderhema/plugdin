import type { FirebaseApp } from 'firebase/app';
import { readFirebaseConfig, type FirebaseConfig } from '../ai/config';

let appCheckReady = false;

export function getFirebaseConfig(): FirebaseConfig | null {
  return readFirebaseConfig();
}

/**
 * Shared Firebase app used by AI Logic and Auth. App Check is initialised once,
 * the same way the AI backend used to do it on its own.
 */
export async function getFirebaseApp(): Promise<FirebaseApp | null> {
  const cfg = readFirebaseConfig();
  if (!cfg) return null;
  const { getApps, initializeApp } = await import('firebase/app');
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain,
      projectId: cfg.projectId,
      appId: cfg.appId,
    });
  await ensureAppCheck(app, cfg);
  return app;
}

async function ensureAppCheck(app: FirebaseApp, cfg: FirebaseConfig): Promise<void> {
  if (appCheckReady || typeof window === 'undefined') return;
  appCheckReady = true;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (cfg.appCheckDebugToken && local) {
    window.FIREBASE_APPCHECK_DEBUG_TOKEN =
      cfg.appCheckDebugToken === 'true' ? true : cfg.appCheckDebugToken;
  }
  if (!cfg.recaptchaSiteKey && !(cfg.appCheckDebugToken && local)) return;
  const checkMod = await import('firebase/app-check');
  try {
    checkMod.initializeAppCheck(app, {
      provider: new checkMod.ReCaptchaEnterpriseProvider(cfg.recaptchaSiteKey || 'debug-only'),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Already initialised by a previous caller (AI backend or Auth).
  }
}
