import { useRef, useState, type DragEvent } from 'react';
import { INITIAL_DOCUMENTS } from '../../mock/documents';
import type { Sensitivity } from '../../services/ai/types';
import { useAppStore } from '../../state/AppStore';
import type { KnowledgeDocument } from '../../types';
import { formatBytes, formatDateTime, formatNumber } from '../../utils/format';
import {
  AlertIcon,
  AtIcon,
  FileIcon,
  LockIcon,
  RefreshIcon,
  SearchIcon,
  TableIcon,
  TrashIcon,
  UploadIcon,
} from '../Icons';
import { Sheet } from '../Sheet';
import { ConnectionsMiniList } from './ConnectionsMiniList';

const MAX_BYTES = 250 * 1024 * 1024;

type FileFilter = 'all' | 'confidential' | 'needs_fix';

const SENSITIVITY_OPTIONS: { id: Sensitivity; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'internal', label: 'Team' },
  { id: 'confidential', label: 'Confidential' },
];

export function FilesPanel({
  onOpenMcp,
  onMentionFile,
}: {
  onOpenMcp: () => void;
  onMentionFile?: (docId: string) => void;
}) {
  const { assistant, documents, setDocuments, showToast } = useAppStore();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FileFilter>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewDoc = documents.find((d) => d.id === previewDocId) ?? null;

  const totalBytes = documents.reduce((sum, d) => sum + d.sizeBytes, 0);
  const usedPct = Math.min(100, Math.max(2, Math.round((totalBytes / MAX_BYTES) * 100)));
  const confidentialCount = documents.filter((d) => d.sensitivity === 'confidential').length;
  const failedCount = documents.filter((d) => d.status === 'parse_failed').length;

  const visibleDocs = documents.filter((d) => {
    if (filter === 'confidential' && d.sensitivity !== 'confidential') return false;
    if (filter === 'needs_fix' && d.status !== 'parse_failed') return false;
    if (search.trim() && !d.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const handleUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: KnowledgeDocument[] = Array.from(files).map((f) => {
      const ext = f.name.split('.').pop()?.toLowerCase();
      const type =
        ext === 'xlsx' || ext === 'xls'
          ? 'Sheet'
          : ext === 'csv'
            ? 'CSV'
            : ext === 'doc' || ext === 'docx'
              ? 'Doc'
              : 'PDF';
      return {
        id: `doc-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        name: f.name,
        type,
        sizeBytes: Math.max(12_400, f.size),
        pages: Math.max(2, Math.min(35, Math.round(f.size / 95_000) || 4)),
        sensitivity: 'internal',
        lastIndexedAt: new Date().toISOString(),
        status: 'indexed',
        keywords: f.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean),
        summary: `Uploaded file ${f.name} indexed for ${assistant.companyName}.`,
      };
    });
    setDocuments((prev) => [...added, ...prev]);
    setFilter('all');
    showToast({
      message:
        added.length === 1 ? `Added ${added[0].name}.` : `Added ${added.length} files.`,
    });
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleUpload(e.dataTransfer.files);
  };

  const handleSensitivity = (id: string, sensitivity: Sensitivity) => {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, sensitivity } : d)));
    showToast({
      message:
        sensitivity === 'confidential'
          ? 'Locked on this device only (Confidential).'
          : sensitivity === 'internal'
            ? 'Set to Team — can use cloud for large jobs.'
            : 'Set to Open — can use device or cloud.',
    });
  };

  const handleReindex = (id: string) => {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, status: 'indexing' } : d)));
    window.setTimeout(() => {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === id
            ? { ...d, status: 'indexed', lastIndexedAt: new Date().toISOString() }
            : d
        )
      );
      showToast({ message: 'Refreshed locally on this device.' });
    }, 600);
  };

  const handleFixParse = (id: string) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: 'indexing', parseError: undefined } : d))
    );
    window.setTimeout(() => {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === id
            ? { ...d, status: 'indexed', pages: 14, lastIndexedAt: new Date().toISOString() }
            : d
        )
      );
      showToast({ message: `Text scan finished — 14 pages ready for ${assistant.name}.` });
    }, 750);
  };

  const handleRemove = (id: string) => {
    const doc = documents.find((d) => d.id === id);
    if (!doc) return;
    const idx = documents.findIndex((d) => d.id === id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    showToast(
      {
        message: `Removed ${doc.name}.`,
        undoLabel: 'Undo',
        onUndo: () => {
          setDocuments((prev) => {
            if (prev.some((d) => d.id === doc.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(idx, next.length), 0, doc);
            return next;
          });
        },
      },
      8000
    );
  };

  return (
    <div className="relative space-y-5">
      <div className="space-y-1">
        <h2 className="astryx-heading-2 text-ink">Company files</h2>
        <p className="astryx-supporting">
          Drop your PDFs or spreadsheets below. Tap <strong className="font-medium text-ink">Confidential</strong> on any file to keep it strictly on this device.
        </p>
      </div>

      {/* No-code Drag & Drop Upload Zone */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="sr-only"
        aria-label="Upload company files"
        onChange={(e) => handleUpload(e.target.files)}
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`btn-press w-full rounded-2xl border border-dashed px-4 py-4 text-center cursor-pointer transition-colors ${
          isDragging
            ? 'border-accent bg-graphite/70'
            : 'border-edge bg-subtle/70 hover:bg-subtle hover:border-iron'
        }`}
      >
        <span className="inline-flex items-center justify-center h-9 w-9 rounded-xl bg-surface border border-hairline text-ink mb-2">
          <UploadIcon size={17} />
        </span>
        <span className="block text-sm font-medium text-ink">
          {isDragging ? 'Release to add files' : 'Drop files here or click to upload'}
        </span>
        <span className="block text-xs text-muted mt-0.5">
          PDF, Excel, CSV, or Word · Indexed on this device ({formatBytes(totalBytes)} of 250&nbsp;MB)
        </span>
        <span
          aria-hidden="true"
          className="mt-3 block h-1 w-full max-w-[220px] mx-auto rounded-full bg-graphite overflow-hidden"
        >
          <span className="block h-full bg-accent rounded-full" style={{ width: `${usedPct}%` }} />
        </span>
      </button>

      {/* Quick Filters + Search */}
      <div className="space-y-2.5">
        <div
          role="tablist"
          aria-label="Filter files by status"
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-subtle border border-hairline"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`btn-press min-h-[32px] px-2 rounded-lg text-xs cursor-pointer whitespace-nowrap tabular-nums ${
              filter === 'all'
                ? 'bg-accent text-accent-ink font-semibold'
                : 'bg-transparent text-muted hover:text-ink font-medium'
            }`}
          >
            All ({documents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'confidential'}
            onClick={() => setFilter('confidential')}
            className={`btn-press min-h-[32px] px-2 rounded-lg text-xs cursor-pointer whitespace-nowrap tabular-nums ${
              filter === 'confidential'
                ? 'bg-accent text-accent-ink font-semibold'
                : 'bg-transparent text-muted hover:text-ink font-medium'
            }`}
          >
            Locked ({confidentialCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'needs_fix'}
            onClick={() => setFilter('needs_fix')}
            className={`btn-press min-h-[32px] px-2 rounded-lg text-xs cursor-pointer whitespace-nowrap tabular-nums ${
              filter === 'needs_fix'
                ? 'bg-accent text-accent-ink font-semibold'
                : failedCount > 0
                  ? 'bg-transparent text-danger font-medium hover:text-ink'
                  : 'bg-transparent text-muted hover:text-ink font-medium'
            }`}
          >
            Needs fix ({failedCount})
          </button>
        </div>

        <div className="relative">
          <label htmlFor="side-files-search" className="sr-only">
            Search files by name
          </label>
          <SearchIcon
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-smoke"
          />
          <input
            id="side-files-search"
            name="fileSearch"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files by name…"
            className="inset-well w-full min-h-[38px] pl-8 pr-3 text-sm placeholder:text-smoke"
          />
        </div>
      </div>

      {/* Document List with 1-Tap Privacy Toggle */}
      {documents.length === 0 ? (
        <div className="py-5 border-y border-hairline text-center space-y-2.5">
          <p className="text-sm font-medium text-ink">No files uploaded yet</p>
          <p className="text-xs text-muted">
            Upload your own files above, or load sample documents to try {assistant.name}.
          </p>
          <button
            type="button"
            onClick={() => setDocuments(INITIAL_DOCUMENTS)}
            className="btn-secondary text-xs"
          >
            Restore sample files
          </button>
        </div>
      ) : visibleDocs.length === 0 ? (
        <div className="py-4 border-y border-hairline text-center space-y-2">
          <p className="text-xs text-muted">
            {filter === 'needs_fix'
              ? `All files are readable and ready for ${assistant.name}.`
              : 'No files match this filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearch('');
            }}
            className="btn-press text-xs link-inline bg-transparent border-0 cursor-pointer"
          >
            Show all files
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-hairline border-t border-hairline">
          {visibleDocs.map((doc) => {
            const Icon = doc.type === 'Sheet' || doc.type === 'CSV' ? TableIcon : FileIcon;
            const isConfidential = doc.sensitivity === 'confidential';
            return (
              <li key={doc.id} className="py-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon
                      size={16}
                      filled={isConfidential}
                      className={`shrink-0 mt-0.5 ${isConfidential ? 'text-danger' : 'text-muted'}`}
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setPreviewDocId(doc.id)}
                        title={`Inspect ${doc.name}`}
                        translate="no"
                        className="block max-w-full text-left text-sm font-medium text-ink hover:underline truncate bg-transparent border-0 p-0 cursor-pointer"
                      >
                        {doc.name}
                      </button>
                      <p className="text-xs text-smoke tabular-nums">
                        {formatBytes(doc.sizeBytes)} ·{' '}
                        {doc.status === 'parse_failed'
                          ? 'Could not read scan'
                          : doc.status === 'indexing'
                            ? 'Reading file…'
                            : `${formatNumber(doc.pages)}\u00A0pages`}
                        {' · '}
                        <span className={isConfidential ? 'text-danger font-medium' : 'text-muted'}>
                          {isConfidential ? 'Device only' : 'Device + cloud'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {onMentionFile && (
                      <button
                        type="button"
                        disabled={doc.status !== 'indexed'}
                        onClick={() => onMentionFile(doc.id)}
                        aria-label={`Mention ${doc.name} in chat`}
                        title={
                          doc.status === 'indexed'
                            ? `Mention @${doc.name} in chat`
                            : 'Finish indexing before mentioning'
                        }
                        className="btn-press inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <AtIcon size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleReindex(doc.id)}
                      aria-label={`Refresh ${doc.name}`}
                      title="Refresh file index"
                      className="btn-press inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer"
                    >
                      <RefreshIcon size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(doc.id)}
                      aria-label={`Remove ${doc.name}`}
                      title="Remove file"
                      className="btn-press inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-danger hover:bg-ember-hush bg-transparent border-0 cursor-pointer"
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>

                {doc.status === 'parse_failed' && (
                  <div className="rounded-xl border border-danger/35 bg-ember-hush p-3 space-y-2">
                    <p className="text-xs text-ink flex items-start gap-1.5 leading-snug">
                      <AlertIcon size={14} filled className="shrink-0 mt-0.5 text-danger" />
                      <span>{doc.parseError}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => handleFixParse(doc.id)}
                      className="btn-primary text-xs min-h-[34px] py-1 px-3 w-full"
                    >
                      Fix automatically with text scan
                    </button>
                  </div>
                )}

                {/* 1-Tap Visual Privacy Selector (replaces native dropdown) */}
                <div
                  role="radiogroup"
                  aria-label={`Privacy level for ${doc.name}`}
                  className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-subtle border border-hairline"
                >
                  {SENSITIVITY_OPTIONS.map((opt) => {
                    const active = doc.sensitivity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSensitivity(doc.id, opt.id)}
                        className={`btn-press inline-flex items-center justify-center gap-1 min-h-[30px] px-2 rounded-md text-xs cursor-pointer whitespace-nowrap ${
                          active
                            ? opt.id === 'confidential'
                              ? 'bg-ember-hush text-danger font-semibold border border-danger/35'
                              : 'bg-surface text-ink font-semibold border border-hairline'
                            : 'bg-transparent text-muted hover:text-ink font-medium border border-transparent'
                        }`}
                      >
                        {opt.id === 'confidential' && <LockIcon size={11} filled={active} />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConnectionsMiniList onOpenMcp={onOpenMcp} />

      <Sheet
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDocId(null)}
        title={previewDoc?.name ?? 'File details'}
        description={
          previewDoc
            ? `${previewDoc.type} · ${formatBytes(previewDoc.sizeBytes)} · ${
                previewDoc.sensitivity === 'confidential' ? 'Device only' : 'Device + cloud'
              }`
            : undefined
        }
      >
        {previewDoc && (
          <div className="space-y-5">
            <section className="space-y-1.5">
              <h3 className="text-xs font-medium text-muted">Indexed summary</h3>
              <p className="text-sm text-ink leading-relaxed">{previewDoc.summary}</p>
            </section>

            {previewDoc.status === 'parse_failed' && previewDoc.parseError && (
              <div className="rounded-xl border border-danger/35 bg-ember-hush p-3 space-y-2.5">
                <p className="text-xs text-ink leading-snug">{previewDoc.parseError}</p>
                <button
                  type="button"
                  onClick={() => handleFixParse(previewDoc.id)}
                  className="btn-primary text-xs min-h-[36px] w-full"
                >
                  Fix automatically with text scan
                </button>
              </div>
            )}

            <dl className="divide-y divide-hairline border-y border-hairline text-xs">
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="text-muted">Pages</dt>
                <dd className="font-mono text-ink tabular-nums">
                  {previewDoc.status === 'parse_failed'
                    ? 'Needs text scan'
                    : `${formatNumber(previewDoc.pages)} pages`}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="text-muted">Privacy rule</dt>
                <dd
                  className={
                    previewDoc.sensitivity === 'confidential'
                      ? 'font-medium text-danger'
                      : 'text-ink'
                  }
                >
                  {previewDoc.sensitivity === 'confidential'
                    ? 'Confidential — locked on this device'
                    : previewDoc.sensitivity === 'internal'
                      ? 'Team — device first, cloud if large'
                      : 'Open — device or cloud'}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="text-muted">Last indexed</dt>
                <dd className="font-mono text-ink tabular-nums">
                  {formatDateTime(previewDoc.lastIndexedAt)}
                </dd>
              </div>
              {previewDoc.keywords.length > 0 && (
                <div className="py-2.5 flex items-baseline justify-between gap-4">
                  <dt className="text-muted shrink-0">Topics</dt>
                  <dd className="text-right text-ink">
                    {previewDoc.keywords.slice(0, 6).join(' · ')}
                  </dd>
                </div>
              )}
            </dl>

            <div className="space-y-2">
              {onMentionFile && (
                <button
                  type="button"
                  disabled={previewDoc.status !== 'indexed'}
                  onClick={() => {
                    onMentionFile(previewDoc.id);
                    setPreviewDocId(null);
                  }}
                  className="btn-primary w-full text-xs min-h-[40px]"
                >
                  <AtIcon size={15} />
                  <span>
                    Ask <span translate="no">{assistant.name}</span> with @{previewDoc.name}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleReindex(previewDoc.id)}
                className="btn-secondary w-full text-xs min-h-[38px]"
              >
                <RefreshIcon size={14} />
                <span>Refresh local index</span>
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
