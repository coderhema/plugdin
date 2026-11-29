import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  connectGoogle as connectGoogleAccount,
  disconnectGoogle,
  watchFirebaseUser,
  type GoogleIdentity,
} from './auth';

interface GoogleSessionValue {
  identity: GoogleIdentity | null;
  accessToken: string | null;
  connected: boolean;
  /** Firebase user is present but the Google access token was lost on reload. */
  needsReconnect: boolean;
  busy: boolean;
  error: string | null;
  connect: () => Promise<boolean>;
  disconnect: () => Promise<void>;
  clearError: () => void;
}

const GoogleSessionContext = createContext<GoogleSessionValue | null>(null);

export function GoogleSessionProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<GoogleIdentity | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;
    void watchFirebaseUser((next) => {
      if (cancelled) return;
      setIdentity(next);
      if (!next) setAccessToken(null);
    }).then((unsub) => {
      unsubscribe = unsub;
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const connect = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await connectGoogleAccount();
      setIdentity(result.identity);
      setAccessToken(result.accessToken);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect Google.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    setBusy(true);
    try {
      await disconnectGoogle();
    } finally {
      setIdentity(null);
      setAccessToken(null);
      setBusy(false);
    }
  }, []);

  const value = useMemo<GoogleSessionValue>(
    () => ({
      identity,
      accessToken,
      connected: Boolean(identity && accessToken),
      needsReconnect: Boolean(identity && !accessToken),
      busy,
      error,
      connect,
      disconnect,
      clearError: () => setError(null),
    }),
    [identity, accessToken, busy, error, connect, disconnect]
  );

  return <GoogleSessionContext.Provider value={value}>{children}</GoogleSessionContext.Provider>;
}

export function useGoogleSession(): GoogleSessionValue {
  const ctx = useContext(GoogleSessionContext);
  if (!ctx) {
    throw new Error('useGoogleSession must be used inside GoogleSessionProvider');
  }
  return ctx;
}
