import { SiteFooter } from './SiteFooter';
import { ThemeToggle } from './ThemeToggle';
import { useSession } from '../services/session/SessionProvider';

export function WelcomePage() {
  const { busy, error, continueAsGuest, continueWithGoogle, clearError } = useSession();

  return (
    <div className="app-shell relative bg-ground text-ink flex flex-col sm:p-2.5">
      <div className="relative flex-1 flex flex-col min-h-0 bg-surface sm:rounded-2xl sm:border sm:border-hairline overflow-hidden">
        <header className="shrink-0 h-14 px-4 sm:px-6 border-b border-hairline flex items-center justify-between gap-3">
          <span className="font-sans text-sm font-medium tracking-tight text-ink" translate="no">
            Plugdin
          </span>
          <ThemeToggle />
        </header>
        <main
          data-testid="welcome-page"
          className="chat-scroll relative px-4 sm:px-6 py-8 flex flex-col"
        >
          <div className="max-w-[440px] w-full mx-auto my-auto space-y-7 text-center">
            <div className="space-y-2">
              <h1 className="allo-display text-ink">Welcome to Plugdin</h1>
              <p className="text-sm text-muted leading-relaxed">
                Your chats, files, and actions live in your own space on this device. Nothing is
                shared with other people who use Plugdin.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  clearError();
                  void continueWithGoogle();
                }}
                className="btn-primary w-full justify-center disabled:opacity-60"
              >
                {busy ? 'Working…' : 'Continue with Google'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  clearError();
                  void continueAsGuest();
                }}
                className="btn-press w-full min-h-[40px] px-4 rounded-full text-sm font-medium text-ink bg-subtle hover:bg-graphite/70 border border-hairline cursor-pointer disabled:opacity-60"
              >
                Continue as guest
              </button>
            </div>

            {error && (
              <p role="alert" className="text-[12px] text-danger leading-snug">
                {error}
              </p>
            )}

            <p className="text-[11px] text-smoke leading-relaxed">
              A guest space stays on this browser. You can link it to Google later. Connecting
              Calendar, Gmail, Sheets, or Drive is optional, and Confidential files stay on this
              device.
            </p>
          </div>
          <SiteFooter />
        </main>
      </div>
    </div>
  );
}
