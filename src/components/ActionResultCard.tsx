import type { ActionResult, ActionStep } from '../services/actions/types';
import { CheckIcon, AlertIcon } from './Icons';

interface ActionResultCardProps {
  step: ActionStep;
  result: ActionResult;
}

export function ActionResultCard({ step, result }: ActionResultCardProps) {
  return (
    <div
      role="status"
      data-testid="action-result-card"
      className={`rounded-lg border bg-surface p-4 space-y-2 ${
        result.ok ? 'border-edge' : 'border-coral-pulse/40'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {result.ok ? (
            <CheckIcon size={16} className="shrink-0 mt-0.5 text-ink" />
          ) : (
            <AlertIcon size={16} filled className="shrink-0 mt-0.5 text-coral-pulse" />
          )}
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-ink">{step.title}</p>
            <p className="text-xs text-muted">{step.where}</p>
          </div>
        </div>
        {result.dryRun && (
          <span className="shrink-0 text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-ember-hush text-ink border border-coral-pulse/30">
            Preview, not sent
          </span>
        )}
      </div>
      <p className="text-sm text-ink leading-relaxed">{result.summary}</p>
      {result.links.length > 0 && (
        <ul className="space-y-1">
          {result.links.map((link) => (
            <li key={link.href + link.label}>
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium link-inline break-all"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
