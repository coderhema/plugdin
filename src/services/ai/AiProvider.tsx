import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createAiService } from './index';
import type { AiService } from './types';

const AiContext = createContext<AiService | null>(null);

export function AiProvider({
  service,
  children,
}: {
  service?: AiService;
  children: ReactNode;
}) {
  const instance = useMemo(() => service ?? createAiService(), [service]);
  return <AiContext.Provider value={instance}>{children}</AiContext.Provider>;
}

export function useAi(): AiService {
  const ctx = useContext(AiContext);
  if (!ctx) {
    throw new Error('useAi() must be used inside an <AiProvider>.');
  }
  return ctx;
}
