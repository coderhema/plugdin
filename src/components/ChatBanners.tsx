import type { DeviceStatus, RouteDecision } from '../services/ai/types';
import { formatNumber } from '../utils/format';
import { AlertIcon, LockIcon } from './Icons';

interface DeviceAndOfflineBannersProps {
  deviceStatus: { status: DeviceStatus; progress?: number; detail: string };
  downloadingPct: number | null;
  isOffline: boolean;
  onPrepareDevice: () => void;
}

export function DeviceAndOfflineBanners({
  deviceStatus,
  downloadingPct,
  isOffline,
  onPrepareDevice,
}: DeviceAndOfflineBannersProps) {
  return (
    <>
      {deviceStatus.status === 'unavailable' && (
        <div role="status" className="rounded-lg border border-edge bg-surface p-3.5 flex items-start gap-3">
          <AlertIcon size={17} className="shrink-0 mt-0.5 text-ink" />
          <div className="text-sm space-y-0.5 min-w-0">
            <p className="font-semibold text-ink">
              On-device AI is unavailable in this browser
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Non-Confidential questions will route to the cloud, and Plugdin will ask before sending. Confidential files remain locked on your device.
            </p>
          </div>
        </div>
      )}

      {(deviceStatus.status === 'downloading' || deviceStatus.status === 'downloadable') && (
        <div
          role="status"
          className="rounded-lg border border-edge bg-surface p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-sm space-y-0.5 min-w-0">
            <p className="font-semibold text-ink tabular-nums">
              Device AI model{' '}
              {downloadingPct !== null
                ? `downloading ${downloadingPct}%`
                : deviceStatus.detail}
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Once saved in your browser, short and Confidential questions run locally without a network call.
            </p>
          </div>
          <button
            type="button"
            onClick={onPrepareDevice}
            disabled={downloadingPct !== null}
            className="btn-secondary text-xs min-h-[36px] shrink-0 w-full sm:w-auto"
          >
            {downloadingPct !== null
              ? `Downloading ${downloadingPct}%…`
              : 'Finish model download'}
          </button>
        </div>
      )}

      {isOffline && (
        <div role="status" className="rounded-lg border border-coral-pulse/40 bg-ember-hush p-3.5 flex items-start gap-3">
          <AlertIcon size={17} filled className="shrink-0 mt-0.5 text-coral-pulse" />
          <div className="text-sm space-y-0.5 min-w-0">
            <p className="font-semibold text-danger">You are offline</p>
            <p className="text-xs text-ink/90 leading-relaxed">
              On-device answers still work as normal. Cloud jobs are paused until your connection returns.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

interface RouteInterruptCardsProps {
  pendingConsent: { question: string; privateMode: boolean; decision: RouteDecision } | null;
  blockedJob: { question: string; privateMode: boolean; decision: RouteDecision } | null;
  errorJob: { question: string; message: string } | null;
  isOffline: boolean;
  onConfirmCloud: () => void;
  onCancelCloud: () => void;
  onNarrowQuestion: () => void;
  onAllowCloudOnce: () => void;
  onRetryError: () => void;
}

export function RouteInterruptCards({
  pendingConsent,
  blockedJob,
  errorJob,
  isOffline,
  onConfirmCloud,
  onCancelCloud,
  onNarrowQuestion,
  onAllowCloudOnce,
  onRetryError,
}: RouteInterruptCardsProps) {
  return (
    <>
      {pendingConsent && (
        <div
          role="region"
          aria-label="Confirm cloud routing"
          className="rounded-lg border border-cloud/45 bg-surface p-4 space-y-3"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink tabular-nums">
              Sending to the cloud: {formatNumber(pendingConsent.decision.docsTouched)}{' '}
              {pendingConsent.decision.docsTouched === 1 ? 'document' : 'documents'}
              {pendingConsent.decision.pagesTouched
                ? `, ${formatNumber(pendingConsent.decision.pagesTouched)} pages`
                : ''}
            </p>
            <p className="text-xs text-muted leading-relaxed">{pendingConsent.decision.reason}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={onConfirmCloud}
              className="btn-primary text-xs min-h-[38px] w-full sm:w-auto"
            >
              Send to cloud
            </button>
            <button
              type="button"
              onClick={onCancelCloud}
              className="btn-secondary text-xs min-h-[38px] w-full sm:w-auto"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {blockedJob && (
        <div role="alert" className="rounded-lg border border-coral-pulse/45 bg-ember-hush p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <LockIcon size={17} filled className="text-coral-pulse shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-semibold text-ink">
                {blockedJob.decision.blocked === 'confidential_needs_cloud'
                  ? 'Stopped: Confidential file cannot go to the cloud'
                  : 'Stopped: Too large for this device'}
              </p>
              <p className="text-xs text-ink/90 leading-relaxed">{blockedJob.decision.reason}</p>
              {blockedJob.decision.blocked === 'confidential_needs_cloud' && (
                <p className="text-xs text-muted leading-relaxed">
                  Documents marked Confidential never leave this device. Narrow your question to a single section or review the file’s label in Files.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={onNarrowQuestion}
              className="btn-primary text-xs min-h-[38px] w-full sm:w-auto"
            >
              Narrow the question
            </button>
            <button
              type="button"
              disabled={blockedJob.decision.blocked === 'confidential_needs_cloud' || isOffline}
              onClick={onAllowCloudOnce}
              className="btn-secondary text-xs min-h-[38px] w-full sm:w-auto"
            >
              Allow cloud once
            </button>
          </div>
        </div>
      )}

      {errorJob && (
        <div
          role="alert"
          className="rounded-lg border border-coral-pulse/45 bg-ember-hush p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-sm text-ink">{errorJob.message}</p>
          <button
            type="button"
            onClick={onRetryError}
            className="btn-secondary text-xs min-h-[36px] w-full sm:w-auto shrink-0"
          >
            Try again
          </button>
        </div>
      )}
    </>
  );
}
