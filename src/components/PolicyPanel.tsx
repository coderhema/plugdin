import type { Policy, RoutingMode } from '../services/ai/types';
import { formatNumber } from '../utils/format';
import { CheckIcon, LockIcon } from './Icons';

interface PolicyPanelProps {
  policy: Policy;
  onChange: (next: Policy) => void;
  compact?: boolean;
}

const PRESETS: { id: RoutingMode; label: string; description: string }[] = [
  {
    id: 'device_first',
    label: 'Smart balance',
    description: 'Fast everyday questions stay on your device; long multi-file jobs use the cloud.',
  },
  {
    id: 'device_only',
    label: 'Strict device only',
    description: 'Nothing ever leaves this device. Best for fully offline or high-privacy teams.',
  },
  {
    id: 'always_cloud',
    label: 'Cloud for big analysis',
    description: 'Send non-Confidential questions to the cloud for deeper multi-document answers.',
  },
];

export function PolicyPanel({ policy, onChange }: PolicyPanelProps) {
  return (
    <div className="space-y-5">
      {/* 1-Click No-Code Mode Cards */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted">Choose how answers are routed</p>
        <div role="radiogroup" aria-label="Routing mode" className="space-y-2">
          {PRESETS.map((preset) => {
            const active = policy.mode === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ ...policy, mode: preset.id })}
                className={`btn-press w-full text-left rounded-xl border p-3 cursor-pointer flex items-start justify-between gap-3 ${
                  active
                    ? 'bg-subtle border-accent'
                    : 'bg-surface border-hairline hover:border-edge hover:bg-subtle/50'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-ink">{preset.label}</p>
                  <p className="text-xs text-muted leading-snug">{preset.description}</p>
                </div>
                <span
                  aria-hidden="true"
                  className={`inline-flex items-center justify-center h-5 w-5 rounded-full shrink-0 mt-0.5 border ${
                    active
                      ? 'bg-accent border-accent text-accent-ink'
                      : 'bg-transparent border-edge text-transparent'
                  }`}
                >
                  <CheckIcon size={11} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Plain-English Interactive Sliders (only relevant when Smart balance is active) */}
      {policy.mode === 'device_first' && (
        <div className="space-y-4 pt-4 border-t border-hairline">
          <p className="text-xs text-muted leading-relaxed">
            Switch to the cloud automatically when a question reads more than{' '}
            <strong className="font-mono text-ink tabular-nums">
              {formatNumber(policy.cloudAbovePages)} pages
            </strong>{' '}
            or{' '}
            <strong className="font-mono text-ink tabular-nums">
              {formatNumber(policy.cloudAboveDocs)}{' '}
              {policy.cloudAboveDocs === 1 ? 'file' : 'files'}
            </strong>
            .
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-pages" className="font-medium text-ink">
                Max pages on device
              </label>
              <span className="font-mono text-ink tabular-nums">
                {formatNumber(policy.cloudAbovePages)} pages
              </span>
            </div>
            <input
              id="slider-pages"
              type="range"
              min={5}
              max={100}
              step={5}
              value={policy.cloudAbovePages}
              onChange={(e) =>
                onChange({ ...policy, cloudAbovePages: Number(e.target.value) })
              }
              className="w-full accent-[var(--astryx-accent)] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="slider-docs" className="font-medium text-ink">
                Max files on device
              </label>
              <span className="font-mono text-ink tabular-nums">
                {formatNumber(policy.cloudAboveDocs)}{' '}
                {policy.cloudAboveDocs === 1 ? 'file' : 'files'}
              </span>
            </div>
            <input
              id="slider-docs"
              type="range"
              min={1}
              max={10}
              step={1}
              value={policy.cloudAboveDocs}
              onChange={(e) =>
                onChange({ ...policy, cloudAboveDocs: Number(e.target.value) })
              }
              className="w-full accent-[var(--astryx-accent)] cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Safety Guardrails */}
      <div className="space-y-3.5 pt-4 border-t border-hairline">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">
              Confidential files stay on this device
            </p>
            <p className="text-xs text-muted mt-0.5">
              Always protected. Confidential documents are never uploaded to the cloud.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-danger shrink-0 pt-0.5">
            <LockIcon size={13} filled />
            <span>Always on</span>
          </span>
        </div>

        {policy.mode !== 'device_only' && (
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-hairline">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">Ask me before using the cloud</p>
              <p className="text-xs text-muted">
                Shows file and page count so you can approve or cancel first.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={policy.askBeforeCloud}
              aria-label="Ask me before using the cloud"
              onClick={() => onChange({ ...policy, askBeforeCloud: !policy.askBeforeCloud })}
              className="btn-press inline-flex items-center justify-center min-h-[40px] min-w-[40px] bg-transparent border-0 cursor-pointer shrink-0"
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors ${
                  policy.askBeforeCloud
                    ? 'bg-accent border-accent'
                    : 'bg-graphite border-edge'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    policy.askBeforeCloud
                      ? 'translate-x-4 bg-accent-ink'
                      : 'translate-x-0.5 bg-surface'
                  }`}
                />
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
