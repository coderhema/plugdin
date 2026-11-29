import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { WelcomePage } from './components/WelcomePage';
import { useVisualViewportInset } from './hooks/useVisualViewportInset';
import { WorkspacePage } from './pages/WorkspacePage';
import { AiProvider } from './services/ai/AiProvider';
import { GoogleSessionProvider } from './services/google/GoogleSession';
import { SessionProvider, useSession } from './services/session/SessionProvider';
import { ThemeProvider } from './theme/ThemeProvider';
import { ActionLogProvider } from './state/actionLog';
import { AppStoreProvider } from './state/AppStore';

function SessionSplash() {
  return (
    <div className="app-shell relative bg-ground text-ink flex flex-col sm:p-2.5">
      <div className="relative flex-1 flex flex-col min-h-0 bg-surface sm:rounded-2xl sm:border sm:border-hairline overflow-hidden">
        <header className="shrink-0 h-14 px-4 sm:px-6 border-b border-hairline flex items-center">
          <span className="font-sans text-sm font-bold tracking-tight text-ink" translate="no">
            Plugdin
          </span>
        </header>
        <main className="flex-1 flex items-center justify-center px-4">
          <p className="text-sm text-muted">Starting…</p>
        </main>
      </div>
    </div>
  );
}

function AuthedApp() {
  const { status, account } = useSession();
  if (status === 'loading') return <SessionSplash />;
  if (status !== 'ready' || !account) return <WelcomePage />;
  return (
    <GoogleSessionProvider>
      <ActionLogProvider key={account.uid}>
        <AppStoreProvider key={account.uid}>
          <HashRouter>
            <Routes>
              <Route path="/" element={<WorkspacePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </HashRouter>
        </AppStoreProvider>
      </ActionLogProvider>
    </GoogleSessionProvider>
  );
}

export default function App() {
  useVisualViewportInset();
  return (
    <ThemeProvider>
      <AiProvider>
        <SessionProvider>
          <AuthedApp />
        </SessionProvider>
      </AiProvider>
    </ThemeProvider>
  );
}
