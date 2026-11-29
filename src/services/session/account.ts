import type { User } from 'firebase/auth';

export interface Account {
  uid: string;
  isAnonymous: boolean;
  displayName: string;
  email: string;
  photoURL: string;
}

export function accountFromUser(user: User): Account {
  const google = user.providerData.find((p) => p.providerId === 'google.com');
  const isAnonymous = user.isAnonymous && !google;
  const displayName = isAnonymous
    ? 'Guest'
    : user.displayName || google?.displayName || user.email || google?.email || 'Signed in';
  return {
    uid: user.uid,
    isAnonymous,
    displayName,
    email: user.email || google?.email || '',
    photoURL: user.photoURL || google?.photoURL || '',
  };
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

export class AccountAuthError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
    this.name = 'AccountAuthError';
  }
}

export function explainAccountError(err: unknown): string {
  const code = errCode(err);
  const msg = errMessage(err);
  const blob = `${code} ${msg}`;
  if (code === 'auth/operation-not-allowed' || /OPERATION_NOT_ALLOWED/i.test(blob)) {
    if (/anonymous/i.test(blob) || /anonymous/i.test(code)) {
      return 'Guest accounts are not enabled on this Firebase project yet. In the Firebase console open Authentication > Sign-in method and enable Anonymous.';
    }
    return 'That sign-in method is disabled. In the Firebase console open Authentication > Sign-in method and enable it.';
  }
  if (/CONFIGURATION_NOT_FOUND/i.test(blob) || /configuration-not-found/i.test(blob)) {
    return 'Sign-in is not set up on this Firebase project yet. In the Firebase console open Authentication, click Get started if needed, and enable the Anonymous and Google providers.';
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
  if (code === 'auth/credential-already-in-use') {
    return 'That Google account is already used with Plugdin. Sign in with it to open its workspace. This guest space stays on this device.';
  }
  if (/Firebase is not configured|not configured/i.test(blob)) {
    return 'This build has no Firebase web config, so sign-in cannot start.';
  }
  return msg.slice(0, 180) || 'Could not sign in.';
}

async function authOrThrow() {
  const { getFirebaseApp } = await import('../firebase/app');
  const app = await getFirebaseApp();
  if (!app) {
    throw new AccountAuthError(
      'This build has no Firebase web config, so sign-in cannot start.',
      'no-config'
    );
  }
  const authMod = await import('firebase/auth');
  const auth = authMod.getAuth(app);
  return { auth, authMod };
}

function identityProvider(authMod: typeof import('firebase/auth')) {
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export async function continueAsGuest(): Promise<Account> {
  try {
    const { auth, authMod } = await authOrThrow();
    const { user } = await authMod.signInAnonymously(auth);
    return accountFromUser(user);
  } catch (err) {
    if (err instanceof AccountAuthError) throw err;
    throw new AccountAuthError(explainAccountError(err), errCode(err) || 'auth-failed');
  }
}

/**
 * Sign in with Google for identity only (no Calendar/Gmail/Drive scopes).
 * If the current user is a guest, link the anonymous account so this space carries over.
 * If that Google account already exists, fall back to signing into its workspace.
 */
export async function continueWithGoogle(): Promise<{ account: Account; linked: boolean; switched: boolean }> {
  try {
    const { auth, authMod } = await authOrThrow();
    const provider = identityProvider(authMod);
    const current = auth.currentUser;
    if (current?.isAnonymous) {
      try {
        const result = await authMod.linkWithPopup(current, provider);
        return { account: accountFromUser(result.user), linked: true, switched: false };
      } catch (err) {
        if (errCode(err) === 'auth/credential-already-in-use') {
          const cred = authMod.GoogleAuthProvider.credentialFromError(err as Parameters<typeof authMod.GoogleAuthProvider.credentialFromError>[0]);
          if (cred) {
            const result = await authMod.signInWithCredential(auth, cred);
            return { account: accountFromUser(result.user), linked: false, switched: true };
          }
        }
        if (errCode(err) === 'auth/provider-already-linked' || errCode(err) === 'auth/email-already-in-use') {
          const result = await authMod.signInWithPopup(auth, provider);
          return { account: accountFromUser(result.user), linked: false, switched: result.user.uid !== current.uid };
        }
        throw err;
      }
    }
    const result = await authMod.signInWithPopup(auth, provider);
    return { account: accountFromUser(result.user), linked: false, switched: false };
  } catch (err) {
    if (err instanceof AccountAuthError) throw err;
    throw new AccountAuthError(explainAccountError(err), errCode(err) || 'auth-failed');
  }
}

/** Sign out of the current account and start a brand-new guest space. */
export async function signOutToGuest(): Promise<Account> {
  try {
    const { auth, authMod } = await authOrThrow();
    await authMod.signOut(auth);
    const { user } = await authMod.signInAnonymously(auth);
    return accountFromUser(user);
  } catch (err) {
    if (err instanceof AccountAuthError) throw err;
    throw new AccountAuthError(explainAccountError(err), errCode(err) || 'auth-failed');
  }
}

export async function watchAccount(onChange: (account: Account | null) => void): Promise<() => void> {
  const { getFirebaseApp } = await import('../firebase/app');
  const app = await getFirebaseApp();
  if (!app) {
    onChange(null);
    return () => {};
  }
  const { getAuth, onAuthStateChanged } = await import('firebase/auth');
  return onAuthStateChanged(getAuth(app), (user) => {
    onChange(user ? accountFromUser(user) : null);
  });
}

export function isGoogleLinked(account: Account | null): boolean {
  return Boolean(account && !account.isAnonymous);
}
