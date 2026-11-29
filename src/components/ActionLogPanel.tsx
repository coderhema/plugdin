import { ConnectGoogleButton } from './ConnectGoogleButton';
import { useActionLog } from '../state/actionLog';
import { useGoogleSession } from '../services/google/GoogleSession';
import { ACTION_TITLES } from '../services/actions/types';

export function ActionLogPanel() {
  const { entries, clear } = useActionLog();
  const { connected, needsReconnect, identity } = useGoogleSession();

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-[13px] font-medium text-ink">Actions</h2>
          <p className="text-[11px] text-muted leading-snug">
            Schedule, draft email (never send), update a sheet, or search Drive. Every write waits for your approval.
          </p>
        </div>
        <ConnectGoogleButton compact />
      </div>

      <p className="text-[11px] text-smoke leading-snug">
        {connected
          ? `Connected as ${identity?.email}. Approved writes go to your Google account.`
          : needsReconnect
            ? 'Reconnect Google to run approved actions for real.'
            : 'Not connected. Approvals still run as a preview, and nothing is sent.'}
      </p>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-ink">History</p>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="btn-press text-[11px] text-muted hover:text-ink bg-transparent border-0 cursor-pointer px-1 min-h-[28px]"
          >
            Clear
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="text-[11px] text-muted">No actions yet. Ask Plugdin to schedule a meeting or draft an email.</p>
      ) : (
        <ol className="divide-y divide-hairline border-t border-hairline">
          {entries.map((entry) => (
            <li key={entry.id} className="py-2 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-ink truncate">
                  {ACTION_TITLES[entry.result.kind] ?? entry.result.kind}
                </p>
                <time className="text-[10px] font-mono text-smoke shrink-0" dateTime={entry.at}>
                  {new Date(entry.at).toLocaleString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                    day: 'numeric',
                    month: 'short',
                  })}
                </time>
              </div>
              <p className="text-[11px] text-muted line-clamp-1">{entry.question}</p>
              <p className="text-[11px] text-ink/90 leading-snug line-clamp-2">{entry.result.summary}</p>
              <div className="flex items-center gap-2">
                {entry.dryRun && <span className="action-chip">Preview, not sent</span>}
                {entry.result.links[0] && (
                  <a
                    href={entry.result.links[0].href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-medium link-inline"
                  >
                    {entry.result.links[0].label}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
