import { GOOGLE_SCOPES } from './scopes';

export interface GoogleIdentity {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}

/** Access tokens are kept in memory only. After a reload the user may need to reconnect. */
export interface GoogleSession {
  identity: GoogleIdentity | null;
  accessToken: string | null;
  scopes: string[];
}

export class GoogleAuthError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
    this.name = 'GoogleAuthError';
  }
}

function errCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  return '';
}

function errMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string') {
    return (err as { message: string }).message;
  }
  return String(err);
}

/** Map Firebase Auth failures into a short instruction the user can follow. */
export function explainAuthError(err: unknown): string {
  const code = errCode(err);
  const msg = errMessage(err);
  const blob = `${code} ${msg}`;
  if (/CONFIGURATION_NOT_FOUND/i.test(blob) || /configuration-not-found/i.test(blob)) {
    return 'Google sign-in is not set up on this Firebase project yet. In the Firebase console open Authentication, click Get started if needed, enable the Google provider, and add this site under Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed' || /OPERATION_NOT_ALLOWED/i.test(blob)) {
    return 'The Google sign-in provider is disabled. In the Firebase console open Authentication > Sign-in method and enable Google.';
  }
  if (code === 'auth/unauthorized-domain' || /unauthorized-domain/i.test(blob)) {
    return 'This site is not an authorized domain. In the Firebase console open Authentication > Settings > Authorized domains and add this hostname.';
  }
  if (code === 'auth/popup-closed-by-user' || /popup-closed/i.test(blob)) {
    return 'The Google sign-in window was closed before finishing.';
  }
  if (code === 'auth/popup-blocked' || /popup-blocked/i.test(blob)) {
    return 'The browser blocked the sign-in popup. Allow popups for this site and try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Sign-in was cancelled because another popup was already open.';
  }
  if (/Firebase is not configured|not configured/i.test(blob)) {
    return 'This build has no Firebase web config, so Google sign-in cannot start.';
  }
  return `Could not connect Google. ${msg.slice(0, 180)}`;
}

export async function connectGoogle(extraScopes: string[] = []): Promise<{
  identity: GoogleIdentity;
  accessToken: string;
  scopes: string[];
}> {
  const { getFirebaseApp } = await import('../firebase/app');
  const app = await getFirebaseApp();
  if (!app) {
    throw new GoogleAuthError(
      'This build has no Firebase web config, so Google sign-in cannot start.',
      'no-config'
    );
  }
  const authMod = await import('firebase/auth');
  const auth = authMod.getAuth(app);
  const provider = new authMod.GoogleAuthProvider();
  const scopes = Array.from(new Set([...GOOGLE_SCOPES, ...extraScopes]));
  for (const scope of scopes) provider.addScope(scope);
  provider.setCustomParameters({ prompt: 'select_account', include_granted_scopes: 'true' });
  try {
    const result = await authMod.signInWithPopup(auth, provider);
    const cred = authMod.GoogleAuthProvider.credentialFromResult(result);
    const accessToken = cred?.accessToken ?? '';
    const user = result.user;
    if (!accessToken) {
      throw new GoogleAuthError(
        'Google signed in but did not return an access token. Reconnect and accept the Calendar, Gmail, Sheets and Drive permissions.',
        'missing-access-token'
      );
    }
    return {
      identity: {
        uid: user.uid,
        email: user.email ?? '',
        displayName: user.displayName ?? user.email ?? 'Google account',
        photoURL: user.photoURL ?? '',
      },
      accessToken,
      scopes,
    };
  } catch (err) {
    if (err instanceof GoogleAuthError) throw err;
    throw new GoogleAuthError(explainAuthError(err), errCode(err) || 'auth-failed');
  }
}

export async function disconnectGoogle(): Promise<void> {
  const { getFirebaseApp } = await import('../firebase/app');
  const app = await getFirebaseApp();
  if (!app) return;
  const { getAuth, signOut } = await import('firebase/auth');
  await signOut(getAuth(app));
}

export async function watchFirebaseUser(
  onChange: (identity: GoogleIdentity | null) => void
): Promise<() => void> {
  const { getFirebaseApp } = await import('../firebase/app');
  const app = await getFirebaseApp();
  if (!app) {
    onChange(null);
    return () => {};
  }
  const { getAuth, onAuthStateChanged } = await import('firebase/auth');
  return onAuthStateChanged(getAuth(app), (user) => {
    if (!user) {
      onChange(null);
      return;
    }
    onChange({
      uid: user.uid,
      email: user.email ?? '',
      displayName: user.displayName ?? user.email ?? 'Google account',
      photoURL: user.photoURL ?? '',
    });
  });
}
