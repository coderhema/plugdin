import type { Policy, RouteDecision, Source } from '../services/ai/types';
import { formatDuration, formatNumber } from '../utils/format';
import { CableDiagram } from './CableDiagram';
import { ChevronRightIcon } from './Icons';
import { OriginBadge } from './OriginBadge';
import { Sheet } from './Sheet';

interface WhyHereDrawerProps {
  open: boolean;
  onClose: () => void;
  question: string;
  decision: RouteDecision | null;
  sources: Source[];
  policy: Policy;
  durationMs?: number;
}

const MODE_LABELS: Record<Policy['mode'], string> = {
  device_first: 'Device first',
  always_cloud: 'Always cloud',
  device_only: 'Device only',
};

export function WhyHereDrawer({
  open,
  onClose,
  question,
  decision,
  sources,
  policy,
  durationMs,
}: WhyHereDrawerProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Why this answer ran here"
      description="Every answer follows your workspace routing policy."
    >
      {decision ? (
        <div className="space-y-6">
          <div className="space-y-3 pb-5 border-b border-hairline">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-mono text-muted">Route taken</span>
              <OriginBadge origin={decision.origin} />
            </div>
            <CableDiagram destination={decision.origin} leftLabel="Question" />
            <p className="text-sm text-ink leading-relaxed pt-1">{decision.reason}</p>
          </div>

          <section aria-labelledby="why-question-heading" className="space-y-1.5">
            <h3 id="why-question-heading" className="text-xs font-mono text-muted">
              Question asked
            </h3>
            <p className="text-sm text-ink leading-relaxed break-words">“{question}”</p>
          </section>

          <section aria-labelledby="why-numbers-heading" className="space-y-2.5 pt-4 border-t border-hairline">
            <h3 id="why-numbers-heading" className="text-xs font-mono text-muted">
              Job size
            </h3>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-xs text-muted">Estimated tokens</dt>
                <dd className="text-base font-semibold text-ink font-mono tabular-nums mt-0.5">
                  {formatNumber(decision.estTokens)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Documents touched</dt>
                <dd className="text-base font-semibold text-ink font-mono tabular-nums mt-0.5">
                  {formatNumber(decision.docsTouched)}
                  {typeof decision.pagesTouched === 'number' && decision.pagesTouched > 0
                    ? ` (${formatNumber(decision.pagesTouched)}\u00A0p.)`
                    : ''}
                </dd>
              </div>
              {typeof durationMs === 'number' && (
                <div>
                  <dt className="text-xs text-muted">Answer time</dt>
                  <dd className="text-base font-semibold text-ink font-mono tabular-nums mt-0.5">
                    {formatDuration(durationMs)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {sources.length > 0 && (
            <section aria-labelledby="why-sources-heading" className="space-y-2 pt-4 border-t border-hairline">
              <h3 id="why-sources-heading" className="text-xs font-mono text-muted">
                Passages read
              </h3>
              <ul className="divide-y divide-hairline border-t border-hairline">
                {sources.map((src, idx) => (
                  <li key={`${src.docId}-${src.locator}-${idx}`} className="py-2.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-2 min-w-0">
                      <span className="text-sm font-medium text-ink truncate" translate="no">
                        {src.docName}
                      </span>
                      <span className="text-xs font-mono text-smoke shrink-0" translate="no">
                        {src.locator}
                      </span>
                    </div>
                    <p className="text-xs text-muted leading-relaxed">{src.excerpt}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="why-policy-heading" className="space-y-2 pt-4 border-t border-hairline">
            <h3 id="why-policy-heading" className="text-xs font-mono text-muted">
              Policy applied
            </h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Mode</dt>
                <dd className="font-medium text-ink">{MODE_LABELS[policy.mode]}</dd>
              </div>
              <div className="space-y-1.5">
                <dt className="text-muted">Cloud threshold</dt>
                <dd className="min-w-0">
                  <ol
                    aria-label="Cloud routing threshold steps"
                    className="flex items-center flex-wrap gap-1.5 rounded-lg border border-hairline bg-subtle/70 px-2.5 py-2 text-xs font-mono tabular-nums"
                  >
                    <li
                      aria-current={decision.origin === 'on_device' ? 'step' : undefined}
                      className={`inline-flex items-center gap-1.5 ${
                        decision.origin === 'on_device'
                          ? 'text-device font-semibold'
                          : 'text-smoke'
                      }`}
                    >
                      <span className="inline-flex items-center justify-center h-4 w-4 rounded-full border border-current text-[10px] leading-none">
                        1
                      </span>
                      <span>
                        ≤{formatNumber(policy.cloudAbovePages)}p · ≤{formatNumber(policy.cloudAboveDocs)} docs
                      </span>
                    </li>
                    <li aria-hidden="true" className="text-edge inline-flex items-center">
                      <ChevronRightIcon size={11} />
                    </li>
                    <li
                      aria-current={decision.origin === 'cloud' ? 'step' : undefined}
                      className={`inline-flex items-center gap-1.5 ${
                        decision.origin === 'cloud'
                          ? 'text-cloud font-semibold'
                          : 'text-smoke'
                      }`}
                    >
                      <span className="inline-flex items-center justify-center h-4 w-4 rounded-full border border-current text-[10px] leading-none">
                        2
                      </span>
                      <span>
                        &gt;{formatNumber(policy.cloudAbovePages)}p or &gt;{formatNumber(policy.cloudAboveDocs)} docs
                      </span>
                    </li>
                    <li aria-hidden="true" className="text-edge inline-flex items-center">
                      <ChevronRightIcon size={11} />
                    </li>
                    <li
                      className={
                        decision.origin === 'cloud'
                          ? 'text-cloud font-semibold'
                          : 'text-muted'
                      }
                    >
                      Cloud
                    </li>
                  </ol>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Confidential files</dt>
                <dd className="font-medium text-ink">Never sent to cloud</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Ask before cloud</dt>
                <dd className="font-medium text-ink">{policy.askBeforeCloud ? 'On' : 'Off'}</dd>
              </div>
            </dl>
          </section>
        </div>
      ) : null}
    </Sheet>
  );
}
