import type { Origin } from '../services/ai/types';
import { CloudIcon, DeviceIcon } from './Icons';

interface OriginBadgeProps {
  origin: Origin;
  className?: string;
}

/**
 * Unboxed semantic origin indicator pairing a filled Phosphor glyph
 * with crisp monospace prose so state is never conveyed by color alone.
 */
export function OriginBadge({ origin, className = '' }: OriginBadgeProps) {
  const isDevice = origin === 'on_device';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium whitespace-nowrap ${
        isDevice ? 'text-device' : 'text-cloud'
      } ${className}`.trim()}
      translate="no"
    >
      {isDevice ? <DeviceIcon size={14} filled /> : <CloudIcon size={14} filled />}
      <span>{isDevice ? 'On this device' : 'In the cloud'}</span>
    </span>
  );
}
