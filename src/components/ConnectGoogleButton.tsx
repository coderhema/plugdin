import { useGoogleSession } from '../services/google/GoogleSession';

interface ConnectGoogleButtonProps {
  compact?: boolean;
}

export function ConnectGoogleButton({ compact = false }: ConnectGoogleButtonProps) {
  const { identity, connected, needsReconnect, busy, error, connect, disconnect, clearError } =
    useGoogleSession();

  if (connected && identity) {
    return (
      <div className="flex items-center gap-2 min-w-0">
        <span className="hidden sm:inline text-xs text-muted truncate max-w-[14rem]" title={identity.email}>
          {identity.displayName || identity.email}
        </span>
        <button
          type="button"
          onClick={() => void disconnect()}
          className="btn-press text-xs font-medium link-inline bg-transparent border-0 cursor-pointer px-2 py-1 whitespace-nowrap"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1 min-w-0">
      <button
        type="button"
        onClick={() => {
          clearError();
          void connect();
        }}
        disabled={busy}
        className="btn-press inline-flex items-center min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-ink bg-subtle hover:bg-graphite/70 border border-hairline cursor-pointer whitespace-nowrap disabled:opacity-60"
      >
        {busy ? 'Connecting…' : needsReconnect ? 'Reconnect Google' : compact ? 'Connect Google' : 'Connect Google'}
      </button>
      {needsReconnect && !error && (
        <p className="text-[11px] text-muted max-w-[16rem] text-right leading-snug">
          Signed in as {identity?.email}. Reconnect to run actions.
        </p>
      )}
      {error && (
        <p role="alert" className="text-[11px] text-danger max-w-[18rem] text-right leading-snug">
          {error}
        </p>
      )}
    </div>
  );
}
