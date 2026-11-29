import { useState } from 'react';
import type { ActionResult, ActionStep } from '../services/actions/types';
import { ChevronDownIcon, LockIcon } from './Icons';

interface ActionConfirmCardProps {
  step: ActionStep;
  result?: ActionResult;
  dryRun: boolean;
  busy?: boolean;
  onApprove: (edits: Record<string, string>, includeRedacted: boolean) => void;
  onCancel: () => void;
}

function summaryLine(step: ActionStep): string {
  return step.details
    .map((d) => d.value)
    .filter((v) => v && v !== '—')
    .slice(0, 2)
    .join(' · ');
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
  const [detailsOpen, setDetailsOpen] = useState(false);

  const done = step.status === 'done' || step.status === 'error' || Boolean(result);
  const cancelled = step.status === 'cancelled';
  const showFields = editing || detailsOpen;
  const lead = summaryLine(step);

  if (cancelled) {
    return (
      <div className="action-card">
        <p className="text-[13px] font-medium text-ink">{step.title}</p>
        <p className="text-[11px] text-muted mt-0.5">Cancelled. Nothing was sent.</p>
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
      className="action-card space-y-2"
      data-testid="action-confirm-card"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 leading-snug">
          <p className="text-[13px] font-medium text-ink">{step.title}</p>
          <p className="text-[11px] text-smoke">{step.where}</p>
        </div>
        {dryRun && <span className="action-chip shrink-0 mt-0.5">Preview, not sent</span>}
      </div>

      {editing ? (
        <div className="space-y-1.5">
          {step.details.map((field) => (
            <label key={field.key} className="block space-y-0.5">
              <span className="text-[11px] text-muted">{field.label}</span>
              {field.key === 'body' || field.key === 'description' || field.key === 'values' ? (
                <textarea
                  value={edits[field.key] ?? ''}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  rows={3}
                  className="w-full text-[13px] rounded-md border border-hairline bg-transparent px-2 py-1.5 text-ink"
                />
              ) : (
                <input
                  value={edits[field.key] ?? ''}
                  onChange={(e) => setEdits((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full text-[13px] rounded-md border border-hairline bg-transparent px-2 py-1.5 text-ink"
                />
              )}
            </label>
          ))}
        </div>
      ) : (
        <>
          {lead && !showFields && (
            <p className="text-[11px] text-ink/90 leading-snug line-clamp-2">{lead}</p>
          )}
          {showFields && (
            <dl className="space-y-1">
              {step.details.map((field) => (
                <div key={field.key} className="grid grid-cols-[5.25rem_1fr] gap-x-2 gap-y-0 text-[11px] leading-snug">
                  <dt className="text-smoke pt-px">{field.label}</dt>
                  <dd className="text-ink break-words">{field.value || '—'}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}

      {step.details.length > 0 && !editing && (
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((v) => !v)}
          className="btn-press inline-flex items-center gap-0.5 text-[11px] text-muted hover:text-ink bg-transparent border-0 cursor-pointer p-0 min-h-[28px]"
        >
          Details
          <ChevronDownIcon
            size={12}
            className={`transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {step.confidential && (
        <label className="flex items-start gap-1.5 text-[11px] text-ink leading-snug">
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

      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 pt-0.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => onApprove(edits, includeRedacted)}
          className="btn-primary btn-compact"
        >
          {busy ? 'Working…' : dryRun ? 'Approve preview' : 'Approve'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setEditing((v) => !v);
            setDetailsOpen(true);
          }}
          className="btn-press inline-flex items-center justify-center min-h-8 px-2.5 text-[11px] font-medium text-muted hover:text-ink bg-transparent border-0 cursor-pointer"
        >
          {editing ? 'Done' : 'Edit'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="btn-press inline-flex items-center justify-center min-h-8 px-2.5 text-[11px] font-medium text-muted hover:text-ink bg-transparent border-0 cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
