import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ActionLogEntry } from '../services/actions/types';
import { actionLogStorageKey } from '../services/session/persistence';
const MAX = 80;

function load(): ActionLogEntry[] {
  try {
    const raw = window.localStorage.getItem(actionLogStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ActionLogEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(entries: ActionLogEntry[]) {
  try {
    window.localStorage.setItem(actionLogStorageKey(), JSON.stringify(entries.slice(0, MAX)));
  } catch {
    // ignore quota
  }
}

interface ActionLogValue {
  entries: ActionLogEntry[];
  append: (entry: Omit<ActionLogEntry, 'id' | 'at'> & { id?: string; at?: string }) => ActionLogEntry;
  clear: () => void;
}

const ActionLogContext = createContext<ActionLogValue | null>(null);

export function ActionLogProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ActionLogEntry[]>(() => (typeof window === 'undefined' ? [] : load()));

  useEffect(() => {
    save(entries);
  }, [entries]);

  const append = useCallback((entry: Omit<ActionLogEntry, 'id' | 'at'> & { id?: string; at?: string }) => {
    const full: ActionLogEntry = {
      id: entry.id ?? `log-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      at: entry.at ?? new Date().toISOString(),
      question: entry.question,
      result: entry.result,
      dryRun: entry.dryRun,
    };
    setEntries((prev) => [full, ...prev].slice(0, MAX));
    return full;
  }, []);

  const clear = useCallback(() => setEntries([]), []);

  const value = useMemo(() => ({ entries, append, clear }), [entries, append, clear]);
  return <ActionLogContext.Provider value={value}>{children}</ActionLogContext.Provider>;
}

export function useActionLog(): ActionLogValue {
  const ctx = useContext(ActionLogContext);
  if (!ctx) {
    throw new Error('useActionLog must be used inside ActionLogProvider');
  }
  return ctx;
}
