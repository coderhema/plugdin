import type { Origin } from '../services/ai/types';
import { CloudIcon, DeviceIcon } from './Icons';

interface CableDiagramProps {
  destination: Origin;
  leftLabel?: string;
  animateOnce?: boolean;
}

/**
 * Clean monochrome Astryx route line connecting a question to its execution target.
 */
export function CableDiagram({
  destination,
  leftLabel = 'Question',
  animateOnce = false,
}: CableDiagramProps) {
  const isDevice = destination === 'on_device';

  return (
    <div
      className="flex items-center gap-2 min-w-0"
      aria-label={`Route from ${leftLabel} to ${isDevice ? 'this device' : 'the cloud'}`}
    >
      <span className="font-mono text-xs text-smoke shrink-0">{leftLabel}</span>

      <svg
        viewBox="0 0 112 16"
        className="h-4 flex-1 min-w-[44px] max-w-[120px]"
        aria-hidden="true"
      >
        <circle
          cx="4"
          cy="8"
          r="2.25"
          fill="var(--astryx-bg-surface)"
          stroke="var(--astryx-border-focus)"
          strokeWidth="1.5"
        />
        <path
          d="M 7 8 L 98 8"
          fill="none"
          stroke={isDevice ? 'var(--astryx-success)' : 'var(--astryx-info)'}
          strokeWidth="1.5"
          strokeLinecap="round"
          className={animateOnce ? 'cable-animate' : undefined}
        />
        <rect
          x="96"
          y="5.5"
          width="7"
          height="5"
          rx="1"
          fill={isDevice ? 'var(--astryx-success)' : 'var(--astryx-info)'}
        />
        <path
          d="M103 6.75h3.5M103 9.25h3.5"
          stroke="var(--astryx-text-tertiary)"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </svg>

      <span
        className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium shrink-0 ${
          isDevice ? 'text-device' : 'text-cloud'
        }`}
        translate="no"
      >
        {isDevice ? <DeviceIcon size={13} filled /> : <CloudIcon size={13} filled />}
        <span>{isDevice ? 'On this device' : 'In the cloud'}</span>
      </span>
    </div>
  );
}
