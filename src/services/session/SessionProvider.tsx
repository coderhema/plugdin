import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { knowledgeBase } from '../knowledge/knowledgeBase';
import { migrateUnscopedKnowledge } from '../knowledge/db';
import {
  continueAsGuest as signInGuest,
  continueWithGoogle as signInGoogle,
  signOutToGuest as cycleGuest,
  watchAccount,
  type Account,
} from './account';
import { migrateUnscopedLocalStorage, setActiveAccountUid } from './persistence';

export type SessionStatus = 'loading' | 'unauthenticated' | 'ready';

interface SessionValue {
  status: SessionStatus;
  account: Account | null;
  busy: boolean;
  error: string | null;
  continueAsGuest: () => Promise<boolean>;
  continueWithGoogle: () => Promise<boolean>;
  signOutToGuest: () => Promise<boolean>;
  clearError: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

async function activateAccount(account: Account): Promise<void> {
  setActiveAccountUid(account.uid);
  migrateUnscopedLocalStorage(account.uid);
  knowledgeBase.useAccount(account.uid);
  await migrateUnscopedKnowledge(account.uid);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [account, setAccount] = useState<Account | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const suppressWelcome = useRef(false);

  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;
    void watchAccount(async (next) => {
      if (cancelled) return;
      if (!next) {
        setActiveAccountUid('');
        knowledgeBase.useAccount(null);
        setAccount(null);
        setStatus(suppressWelcome.current ? 'loading' : 'unauthenticated');
        return;
      }
      try {
        await activateAccount(next);
        if (cancelled) return;
        setAccount(next);
        setStatus('ready');
      } catch {
        if (cancelled) return;
        setAccount(next);
        setStatus('ready');
      }
    }).then((unsub) => {
      unsubscribe = unsub;
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    suppressWelcome.current = true;
    try {
      await fn();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
      return false;
    } finally {
      suppressWelcome.current = false;
      setBusy(false);
    }
  }, []);

  const continueAsGuest = useCallback(() => run(() => signInGuest()), [run]);
  const continueWithGoogle = useCallback(() => run(() => signInGoogle()), [run]);
  const signOutToGuest = useCallback(() => run(() => cycleGuest()), [run]);

  const value = useMemo<SessionValue>(
    () => ({
      status,
      account,
      busy,
      error,
      continueAsGuest,
      continueWithGoogle,
      signOutToGuest,
      clearError: () => setError(null),
    }),
    [status, account, busy, error, continueAsGuest, continueWithGoogle, signOutToGuest]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside a SessionProvider');
  return ctx;
}
