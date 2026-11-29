import { describe, expect, it } from 'vitest';
import {
  countDocuments,
  filterDocuments,
  formatCompactFileDate,
  formatFileMeta,
  formatStorageUsed,
  sanitizeFileName,
  sortDocuments,
  storageUsedRatio,
} from '../components/SinglePage/filesList';
import type { KnowledgeDocument } from '../types';

function doc(partial: Partial<KnowledgeDocument> & Pick<KnowledgeDocument, 'id' | 'name'>): KnowledgeDocument {
  return {
    type: 'PDF',
    sizeBytes: 1024,
    pages: 1,
    sensitivity: 'open',
    lastIndexedAt: '2026-11-27T14:20:00Z',
    status: 'indexed',
    keywords: [],
    summary: '',
    ...partial,
  };
}

const corpus: KnowledgeDocument[] = [
  doc({
    id: 'a',
    name: 'Rates.xlsx',
    type: 'Sheet',
    sizeBytes: 430_080,
    lastIndexedAt: '2026-11-27T14:20:00Z',
    chunkCount: 12,
  }),
  doc({
    id: 'b',
    name: 'Handbook.pdf',
    type: 'PDF',
    sizeBytes: 2_936_012,
    sensitivity: 'confidential',
    lastIndexedAt: '2026-11-26T09:15:00Z',
    chunkCount: 40,
  }),
  doc({
    id: 'c',
    name: 'Scanned_Waybill.pdf',
    status: 'parse_failed',
    parseError: 'No readable text',
    sizeBytes: 9_017_753,
    lastIndexedAt: '2026-11-28T08:02:00Z',
    pages: 0,
  }),
];

describe('filterDocuments', () => {
  it('returns every file for the All filter', () => {
    expect(filterDocuments(corpus, 'all', '').map((d) => d.id)).toEqual(['a', 'b', 'c']);
  });

  it('keeps only confidential files', () => {
    expect(filterDocuments(corpus, 'confidential', '').map((d) => d.id)).toEqual(['b']);
  });

  it('keeps only files that need a fix', () => {
    expect(filterDocuments(corpus, 'needs_fix', '').map((d) => d.id)).toEqual(['c']);
  });

  it('filters by name, case-insensitively, on top of the status filter', () => {
    expect(filterDocuments(corpus, 'all', 'hand').map((d) => d.id)).toEqual(['b']);
    expect(filterDocuments(corpus, 'confidential', 'rate')).toEqual([]);
  });
});

describe('sortDocuments', () => {
  it('defaults to most recently indexed first', () => {
    expect(sortDocuments(corpus, 'recent').map((d) => d.id)).toEqual(['c', 'a', 'b']);
  });

  it('sorts by name A–Z', () => {
    expect(sortDocuments(corpus, 'name').map((d) => d.name)).toEqual([
      'Handbook.pdf',
      'Rates.xlsx',
      'Scanned_Waybill.pdf',
    ]);
  });

  it('sorts by size, largest first', () => {
    expect(sortDocuments(corpus, 'size').map((d) => d.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('counts and storage', () => {
  it('counts all, confidential, and needs-fix files', () => {
    expect(countDocuments(corpus)).toEqual({ all: 3, confidential: 1, needsFix: 1 });
  });

  it('formats the compact storage line and keeps an empty library at 0%', () => {
    expect(formatStorageUsed(0)).toBe('0 B of 250 MB used');
    expect(storageUsedRatio(0)).toBe(0);
    expect(storageUsedRatio(125 * 1024 * 1024)).toBeCloseTo(0.5);
    expect(storageUsedRatio(500 * 1024 * 1024)).toBe(1);
  });
});

describe('formatFileMeta', () => {
  const now = new Date('2026-11-28T12:00:00Z');

  it('shows type, size, chunks, and a friendly date for a ready file', () => {
    expect(formatFileMeta(corpus[0], now)).toBe('Sheet · 420 KB · 12 chunks · Yesterday');
  });

  it('replaces chunks with status when the file is not ready', () => {
    expect(formatFileMeta(corpus[2], now)).toBe('PDF · 8.6 MB · Could not read · Today');
    expect(
      formatFileMeta({ ...corpus[0], status: 'indexing', chunkCount: undefined }, now)
    ).toMatch(/^Sheet · 420 KB · Reading… · /);
  });

  it('omits the chunk count when it is unknown', () => {
    expect(formatFileMeta({ ...corpus[0], chunkCount: undefined }, now)).toBe(
      'Sheet · 420 KB · Yesterday'
    );
  });

  it('uses Today / Yesterday / a short date', () => {
    expect(formatCompactFileDate('2026-11-28T08:00:00Z', now, 'UTC')).toBe('Today');
    expect(formatCompactFileDate('2026-11-27T08:00:00Z', now, 'UTC')).toBe('Yesterday');
    expect(formatCompactFileDate('2026-11-04T08:00:00Z', now, 'UTC')).toBe('4 Nov');
    expect(formatCompactFileDate('2025-11-04T08:00:00Z', now, 'UTC')).toBe('4 Nov 2025');
  });
});

describe('sanitizeFileName', () => {
  it('trims, collapses space, and keeps a fallback when empty', () => {
    expect(sanitizeFileName('  Q4  Plan  ', 'fallback.pdf')).toBe('Q4 Plan');
    expect(sanitizeFileName('   ', 'fallback.pdf')).toBe('fallback.pdf');
  });
});
