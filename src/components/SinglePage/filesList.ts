import type { KnowledgeDocument } from '../../types';
import { formatBytes, formatNumber } from '../../utils/format';

export type FileFilter = 'all' | 'confidential' | 'needs_fix';
export type FileSort = 'recent' | 'name' | 'size';

export const MAX_LIBRARY_BYTES = 250 * 1024 * 1024;
export const FILE_SORT_LABEL: Record<FileSort, string> = {
  recent: 'Recent',
  name: 'Name',
  size: 'Size',
};

export function countDocuments(documents: KnowledgeDocument[]) {
  return {
    all: documents.length,
    confidential: documents.filter((d) => d.sensitivity === 'confidential').length,
    needsFix: documents.filter((d) => d.status === 'parse_failed').length,
  };
}

export function filterDocuments(
  documents: KnowledgeDocument[],
  filter: FileFilter,
  query: string
): KnowledgeDocument[] {
  const needle = query.trim().toLowerCase();
  return documents.filter((d) => {
    if (filter === 'confidential' && d.sensitivity !== 'confidential') return false;
    if (filter === 'needs_fix' && d.status !== 'parse_failed') return false;
    if (needle && !d.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}

export function sortDocuments(
  documents: KnowledgeDocument[],
  sort: FileSort
): KnowledgeDocument[] {
  const next = [...documents];
  next.sort((a, b) => {
    if (sort === 'name') {
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    }
    if (sort === 'size') {
      return b.sizeBytes - a.sizeBytes || a.name.localeCompare(b.name);
    }
    const byTime = Date.parse(b.lastIndexedAt) - Date.parse(a.lastIndexedAt);
    if (Number.isFinite(byTime) && byTime !== 0) return byTime;
    return a.name.localeCompare(b.name);
  });
  return next;
}

export function formatStorageUsed(bytes: number, maxBytes = MAX_LIBRARY_BYTES): string {
  return `${formatBytes(Math.max(0, bytes))} of ${formatLibraryCap(maxBytes)} used`;
}

function formatLibraryCap(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (Math.abs(mb - Math.round(mb)) < 1e-6) {
    return `${formatNumber(Math.round(mb))}\u00A0MB`;
  }
  return formatBytes(bytes);
}

export function storageUsedRatio(bytes: number, maxBytes = MAX_LIBRARY_BYTES): number {
  if (maxBytes <= 0 || bytes <= 0) return 0;
  return Math.min(1, bytes / maxBytes);
}

function dayKey(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function shiftDayKey(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return [
    utc.getUTCFullYear(),
    String(utc.getUTCMonth() + 1).padStart(2, '0'),
    String(utc.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

export function formatCompactFileDate(
  iso: string | null,
  now = new Date(),
  timeZone?: string
): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  const today = dayKey(now, timeZone);
  const value = dayKey(date, timeZone);
  if (value === today) return 'Today';
  if (value === shiftDayKey(today, -1)) return 'Yesterday';

  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: value.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
  });
  return fmt.format(date);
}

export function formatFileMeta(doc: KnowledgeDocument, now = new Date()): string {
  const parts = [doc.type, formatBytes(doc.sizeBytes)];

  if (doc.status === 'parse_failed') {
    parts.push('Could not read');
  } else if (doc.status === 'indexing') {
    parts.push('Reading…');
  } else if (typeof doc.chunkCount === 'number') {
    parts.push(`${formatNumber(doc.chunkCount)}\u00A0${doc.chunkCount === 1 ? 'chunk' : 'chunks'}`);
  }

  parts.push(formatCompactFileDate(doc.lastIndexedAt, now));
  return parts.join(' · ');
}

export function sanitizeFileName(name: string, fallback: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  return trimmed.length > 0 ? trimmed.slice(0, 180) : fallback;
}
