import { useState } from 'react';
import type { ActivityEntry } from '../types';
import { formatDateTime } from '../utils/format';
import { Avatar } from './Avatar';
import { LockIcon } from './Icons';
import { OriginBadge } from './OriginBadge';

interface TeamActivityLogProps {
  entries: ActivityEntry[];
  assistantName?: string;
}

type ActivityFilter = 'all' | 'on_device' | 'cloud' | 'private';

const FILTERS: { id: ActivityFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'on_device', label: 'Device' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'private', label: 'Private' },
];

export function TeamActivityLog({ entries, assistantName = 'Ada' }: TeamActivityLogProps) {
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const filtered = entries.filter((entry) => {
    if (filter === 'on_device') return entry.origin === 'on_device';
    if (filter === 'cloud') return entry.origin === 'cloud';
    if (filter === 'private') return entry.privateMode || entry.questionPreview === null;
    return true;
  });

  return (
    <section aria-labelledby="activity-log-heading" className="space-y-3">
      <div className="space-y-0.5">
        <h3 id="activity-log-heading" className="astryx-heading-3 text-ink">
          Recent activity
        </h3>
        <p className="astryx-supporting">
          See where each reply ran and which files <span translate="no">{assistantName}</span> read. Private questions are never saved.
        </p>
      </div>

      {/* 1-Tap Activity Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter activity log"
        className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-subtle border border-hairline"
      >
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`btn-press min-h-[30px] px-1.5 rounded-lg text-xs cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-accent text-accent-ink font-semibold'
                  : 'bg-transparent text-muted hover:text-ink font-medium'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs text-muted py-3 text-center border-y border-hairline">
          {entries.length === 0
            ? `No activity recorded yet. Ask ${assistantName} a question to see entries here.`
            : 'No entries match this filter.'}
        </p>
      ) : (
        <ul className="divide-y divide-hairline border-t border-hairline">
          {filtered.map((entry) => (
            <li key={entry.id} className="py-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <Avatar name={entry.actor} size="xs" />
                  <span className="text-xs font-semibold text-ink">{entry.actor}</span>
                  <span aria-hidden="true" className="text-edge">
                    ·
                  </span>
                  <span className="text-xs font-mono text-smoke tabular-nums">
                    {formatDateTime(entry.timestamp)}
                  </span>
                </div>
                <OriginBadge origin={entry.origin} />
              </div>

              {entry.privateMode || entry.questionPreview === null ? (
                <p className="text-xs text-muted inline-flex items-center gap-1.5">
                  <LockIcon size={12} filled className="text-danger" />
                  <span>Private mode — question text not recorded</span>
                </p>
              ) : (
                <p className="text-xs text-ink break-words leading-relaxed">
                  “{entry.questionPreview}”
                </p>
              )}

              {entry.documentsUsed.length > 0 && (
                <p className="text-[11px] font-mono text-smoke break-words" translate="no">
                  {entry.documentsUsed.join(' · ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
