import { useState } from 'react';
import { formatIsoInText } from '../services/actions/dates';
import type { ActionResult, ActionStep } from '../services/actions/types';
import { AlertIcon, CheckIcon, ChevronDownIcon } from './Icons';

interface ActionResultCardProps {
  step: ActionStep;
  result: ActionResult;
}

export function ActionResultCard({ step, result }: ActionResultCardProps) {
  const long = result.summary.length > 140;
  const [open, setOpen] = useState(false);

  return (
    <div
      role="status"
      data-testid="action-result-card"
      className="action-card space-y-1.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5 min-w-0">
          {result.ok ? (
            <CheckIcon size={14} className="shrink-0 mt-0.5 text-ink" />
          ) : (
            <AlertIcon size={14} filled className="shrink-0 mt-0.5 text-danger" />
          )}
          <div className="min-w-0 leading-snug">
            <p className="text-[13px] font-medium text-ink">{step.title}</p>
            <p className="text-[11px] text-smoke">{step.where}</p>
          </div>
        </div>
        {result.dryRun && <span className="action-chip shrink-0 mt-0.5">Preview, not sent</span>}
      </div>
      <p className={`text-[11px] text-ink/90 leading-snug ${long && !open ? 'line-clamp-2' : ''}`}>
        {formatIsoInText(result.summary)}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="btn-press inline-flex items-center gap-0.5 text-[11px] text-muted hover:text-ink bg-transparent border-0 cursor-pointer p-0 min-h-[28px]"
        >
          Details
          <ChevronDownIcon size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      {result.links.length > 0 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
          {result.links.map((link) => (
            <li key={link.href + link.label}>
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-medium link-inline"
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
