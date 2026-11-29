import { ConnectGoogleButton } from './ConnectGoogleButton';
import { useActionLog } from '../state/actionLog';
import { useGoogleSession } from '../services/google/GoogleSession';
import { ACTION_TITLES } from '../services/actions/types';

export function ActionLogPanel() {
  const { entries, clear } = useActionLog();
  const { connected, needsReconnect, identity } = useGoogleSession();

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-sm font-semibold text-ink">Actions</h2>
          <p className="text-xs text-muted leading-relaxed">
            Plugdin can schedule events, draft email (never send), update a sheet, or search Drive. Every write waits
            for your approval.
          </p>
        </div>
        <ConnectGoogleButton compact />
      </div>

      <p className="text-xs text-muted leading-relaxed">
        {connected
          ? `Connected as ${identity?.email}. Approved writes go to your Google account.`
          : needsReconnect
            ? 'Reconnect Google to run approved actions for real.'
            : 'Not connected. Approvals still run as a preview, and nothing is sent.'}
      </p>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink">History</p>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="btn-press text-xs text-muted hover:text-ink bg-transparent border-0 cursor-pointer px-1"
          >
            Clear
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-muted">No actions yet. Ask Plugdin to schedule a meeting or draft an email.</p>
      ) : (
        <ol className="space-y-3">
          {entries.map((entry) => (
            <li key={entry.id} className="rounded-lg border border-hairline bg-subtle/60 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-ink truncate">
                  {ACTION_TITLES[entry.result.kind] ?? entry.result.kind}
                </p>
                <time className="text-[10px] font-mono text-smoke shrink-0" dateTime={entry.at}>
                  {new Date(entry.at).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}
                </time>
              </div>
              <p className="text-xs text-muted line-clamp-2">{entry.question}</p>
              <p className="text-xs text-ink leading-relaxed">{entry.result.summary}</p>
              {entry.dryRun && <p className="text-[10px] font-mono uppercase text-muted">Preview, not sent</p>}
              {entry.result.links[0] && (
                <a
                  href={entry.result.links[0].href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium link-inline"
                >
                  {entry.result.links[0].label}
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
