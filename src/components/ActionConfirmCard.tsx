import { useState } from 'react';
import type { ActionResult, ActionStep } from '../services/actions/types';
import { LockIcon } from './Icons';

interface ActionConfirmCardProps {
  step: ActionStep;
  result?: ActionResult;
  dryRun: boolean;
  busy?: boolean;
  onApprove: (edits: Record<string, string>, includeRedacted: boolean) => void;
  onCancel: () => void;
}

export function ActionConfirmCard({
  step,
  result,
  dryRun,
  busy = false,
  onApprove,
  onCancel,
}: ActionConfirmCardProps) {
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>(() =>
    Object.fromEntries(step.details.map((d) => [d.key, step.args[d.key] ?? d.value]))
  );
  const [includeRedacted, setIncludeRedacted] = useState(step.includeRedacted);

  const done = step.status === 'done' || step.status === 'error' || Boolean(result);
  const cancelled = step.status === 'cancelled';

  if (cancelled) {
    return (
      <div className="rounded-lg border border-edge bg-surface p-4">
        <p className="text-sm font-semibold text-ink">{step.title}</p>
        <p className="text-xs text-muted mt-1">Cancelled. Nothing was sent.</p>
      </div>
    );
  }

  if (done && result) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label={`Confirm ${step.title}`}
      className="rounded-lg border border-edge bg-surface p-4 space-y-3"
      data-testid="action-confirm-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className="text-sm font-semibold text-ink">{step.title}</p>
          <p className="text-xs text-muted">{step.where}</p>
        </div>
        {dryRun && (
          <span className="shrink-0 text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-ember-hush text-ink border border-coral-pulse/30">
            Preview, not sent
          </span>
        )}
      </div>

      {editing ? (
        <div className="space-y-2">
          {step.details.map((field) => (
            <label key={field.key} className="block space-y-1">
              <span className="text-[11px] font-medium text-muted">{field.label}</span>
              {field.key === 'body' || field.key === 'description' || field.key === 'values' ? (
                <textarea
                  value={edits[field.key] ?? ''}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  rows={4}
                  className="w-full text-sm rounded-lg border border-hairline bg-subtle px-3 py-2 text-ink"
                />
              ) : (
                <input
                  value={edits[field.key] ?? ''}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full text-sm rounded-lg border border-hairline bg-subtle px-3 py-2 text-ink"
                />
              )}
            </label>
          ))}
        </div>
      ) : (
        <dl className="space-y-1.5">
          {step.details.map((field) => (
            <div key={field.key} className="grid grid-cols-[6.5rem_1fr] gap-2 text-sm">
              <dt className="text-muted text-xs pt-0.5">{field.label}</dt>
              <dd className="text-ink break-words">{field.value || '—'}</dd>
            </div>
          ))}
        </dl>
      )}

      {step.confidential && (
        <label className="flex items-start gap-2 text-xs text-ink leading-relaxed">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={includeRedacted}
            onChange={(e) => setIncludeRedacted(e.target.checked)}
          />
          <span>
            <LockIcon size={11} filled className="inline -mt-0.5 mr-1 text-danger" />
            Include a redacted excerpt from Confidential file “{step.confidential.docName}”. The full file stays on this
            device.
          </span>
        </label>
      )}

      {dryRun && (
        <p className="text-xs text-muted leading-relaxed">
          Google is not connected, so this stays a preview. Connect Google to run it for real after you approve.
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onApprove(edits, includeRedacted)}
          className="btn-primary text-xs min-h-[36px] px-4"
        >
          {busy ? 'Working…' : dryRun ? 'Approve preview' : 'Approve'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setEditing((v) => !v)}
          className="btn-secondary text-xs min-h-[36px] px-4"
        >
          {editing ? 'Done editing' : 'Edit'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="btn-secondary text-xs min-h-[36px] px-4"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
