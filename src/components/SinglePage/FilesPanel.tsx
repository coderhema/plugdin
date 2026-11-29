import { useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { INITIAL_DOCUMENTS } from '../../mock/documents';
import { addFiles } from '../../services/knowledge/addFiles';
import { HiddenFileInput } from '../HiddenFileInput';
import { knowledgeBase } from '../../services/knowledge/knowledgeBase';
import { useAppStore } from '../../state/AppStore';
import type { KnowledgeDocument } from '../../types';
import { formatBytes, formatDateTime, formatNumber } from '../../utils/format';
import {
  AlertIcon,
  AtIcon,
  FileIcon,
  LockIcon,
  MenuDotsIcon,
  RefreshIcon,
  SearchIcon,
  TableIcon,
  UploadIcon,
} from '../Icons';
import { Sheet } from '../Sheet';
import { ConnectionsMiniList } from './ConnectionsMiniList';
import {
  FILE_SORT_LABEL,
  type FileFilter,
  type FileSort,
  countDocuments,
  filterDocuments,
  formatFileMeta,
  formatStorageUsed,
  sanitizeFileName,
  sortDocuments,
  storageUsedRatio,
} from './filesList';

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
  const [sort, setSort] = useState<FileSort>('recent');
  const [isDragging, setIsDragging] = useState(false);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const previewDoc = documents.find((d) => d.id === previewDocId) ?? null;
  const totalBytes = documents.reduce((sum, d) => sum + d.sizeBytes, 0);
  const usedRatio = storageUsedRatio(totalBytes);
  const counts = countDocuments(documents);
  const visibleDocs = sortDocuments(filterDocuments(documents, filter, search), sort);

  const handleUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setReading(true);
    void addFiles(Array.from(files), totalBytes)
      .then((added) => {
        setDocuments((prev) => [...added, ...prev]);
        setFilter('all');
        setSort('recent');
        const failed = added.filter((d) => d.status === 'parse_failed').length;
        const ok = added.length - failed;
        showToast({
          message:
            failed === 0
              ? added.length === 1
                ? `Read ${added[0].name} on this device.`
                : `Read ${added.length} files on this device.`
              : ok === 0
                ? `Could not read ${failed === 1 ? added[0].name : `${failed} files`}. See the note on the file.`
                : `Read ${ok} file${ok === 1 ? '' : 's'}. ${failed} could not be read.`,
        });
      })
      .finally(() => setReading(false));
  };

  const openPicker = () => {
    if (reading) return;
    fileInputRef.current?.click();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleUpload(e.dataTransfer.files);
  };

  const handleDropKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  const handleSensitivityToggle = (id: string) => {
    const target = documents.find((d) => d.id === id);
    if (!target) return;
    const sensitivity = target.sensitivity === 'confidential' ? 'open' : 'confidential';
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, sensitivity } : d)));
    void knowledgeBase.updateMeta({ ...target, sensitivity });
    showToast({
      message:
        sensitivity === 'confidential'
          ? 'Locked on this device only (Confidential).'
          : 'Removed the confidential lock — can use device or cloud.',
    });
    setOpenMenuId(null);
  };

  const handleRename = (id: string, name: string) => {
    const target = documents.find((d) => d.id === id);
    if (!target) return;
    const nextName = sanitizeFileName(name, target.name);
    setRenamingId(null);
    if (nextName === target.name) return;
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, name: nextName } : d)));
    void knowledgeBase.updateMeta({ ...target, name: nextName });
    showToast({ message: `Renamed to ${nextName}.` });
  };

  const handleReindex = (id: string) => {
    setOpenMenuId(null);
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, status: 'indexing' } : d)));
    window.setTimeout(() => {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, status: 'indexed', lastIndexedAt: new Date().toISOString() } : d
        )
      );
      showToast({ message: 'Refreshed locally on this device.' });
    }, 600);
  };

  const handleFixParse = (id: string) => {
    const doc = documents.find((d) => d.id === id);
    showToast({ message: `Choose a text version of ${doc?.name ?? 'this file'}.` });
    fileInputRef.current?.click();
  };

  const handleRemove = (id: string) => {
    const doc = documents.find((d) => d.id === id);
    if (!doc) return;
    const idx = documents.findIndex((d) => d.id === id);
    const savedChunks = knowledgeBase.chunksOf(id);
    void knowledgeBase.removeDocument(id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    setOpenMenuId(null);
    if (previewDocId === id) setPreviewDocId(null);
    showToast(
      {
        message: `Removed ${doc.name}.`,
        undoLabel: 'Undo',
        onUndo: () => {
          void knowledgeBase.restoreDocument(doc, savedChunks);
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

  const dropLabel = reading
    ? 'Reading files on this device…'
    : isDragging
      ? 'Release to add files'
      : 'Drop files here or click to upload';

  return (
    <div className="relative space-y-4" data-testid="files-panel">
      <div className="space-y-1">
        <h2 className="text-[15px] font-medium tracking-tight text-ink">Files</h2>
        <p className="text-xs text-muted leading-relaxed">
          PDF, Word, CSV, TXT, or Markdown — read on this device.
        </p>
      </div>

      <HiddenFileInput
        id="files-panel-upload"
        inputRef={fileInputRef}
        label="Upload files"
        onFiles={handleUpload}
        disabled={reading}
      />

      <div
        role="button"
        tabIndex={reading ? -1 : 0}
        data-testid="file-dropzone"
        aria-label="Upload files"
        aria-describedby="file-drop-hint"
        aria-disabled={reading}
        onClick={openPicker}
        onKeyDown={handleDropKey}
        onDragOver={(e) => {
          e.preventDefault();
          if (!reading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`file-dropzone ${isDragging ? 'is-dragging' : ''} ${reading ? 'is-reading' : ''}`}
      >
        <svg className="file-dropzone-frame" aria-hidden="true" preserveAspectRatio="none">
          <rect x="0.5" y="0.5" />
        </svg>
        <span className="file-dropzone-icon">
          <UploadIcon size={18} />
        </span>
        <span className="block text-sm font-medium text-ink">{dropLabel}</span>
        <span id="file-drop-hint" className="block text-xs text-muted mt-0.5 truncate">
          PDF, Word, CSV, TXT, or Markdown
        </span>
      </div>

      <div
        data-testid="storage-meter"
        className="flex items-center gap-2.5 min-w-0"
        aria-label={formatStorageUsed(totalBytes)}
      >
        <span
          aria-hidden="true"
          className="h-1 flex-1 min-w-[72px] rounded-full bg-graphite overflow-hidden"
        >
          <span
            className="block h-full rounded-full bg-ink/70"
            style={{ width: `${Math.round(usedRatio * 100)}%` }}
          />
        </span>
        <span className="text-[11px] text-muted tabular-nums whitespace-nowrap shrink-0">
          {formatStorageUsed(totalBytes)}
        </span>
      </div>

      <div className="space-y-2">
        <div
          role="tablist"
          aria-label="Filter files"
          className="flex flex-wrap items-center gap-1"
        >
          {(
            [
              ['all', 'All', counts.all],
              ['confidential', 'Confidential', counts.confidential],
              ['needs_fix', 'Needs fix', counts.needsFix],
            ] as const
          ).map(([id, label, count]) => {
            const active = filter === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(id)}
                className={`btn-press inline-flex items-center gap-1 h-7 px-2 rounded-full text-[11px] cursor-pointer border tabular-nums ${
                  active
                    ? 'bg-accent text-accent-ink border-transparent font-medium'
                    : id === 'needs_fix' && counts.needsFix > 0
                      ? 'bg-transparent text-danger border-hairline hover:bg-subtle font-medium'
                      : 'bg-transparent text-muted border-hairline hover:text-ink hover:bg-subtle font-medium'
                }`}
              >
                <span>{label}</span>
                <span className={active ? 'opacity-80' : 'text-smoke'}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="side-files-search" className="sr-only">
              Search files by name
            </label>
            <SearchIcon
              size={14}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-smoke"
            />
            <input
              id="side-files-search"
              name="fileSearch"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files…"
              className="inset-well w-full min-h-[34px] pl-8 pr-3 text-xs placeholder:text-smoke"
            />
          </div>
          {documents.length > 0 && (
            <SortMenu sort={sort} onChange={setSort} />
          )}
        </div>
      </div>

      {documents.length === 0 ? (
        <div
          data-testid="files-empty"
          className="rounded-2xl border border-hairline bg-subtle/50 px-4 py-8 text-center space-y-2"
        >
          <span className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-surface border border-hairline text-muted">
            <FileIcon size={18} />
          </span>
          <p className="text-sm font-medium text-ink">No files yet</p>
          <p className="text-xs text-muted max-w-[16rem] mx-auto leading-relaxed">
            Drop a file above, or load a few samples to try {assistant.name}.
          </p>
          <button
            type="button"
            data-testid="restore-sample-files"
            onClick={() => setDocuments(INITIAL_DOCUMENTS)}
            className="btn-secondary text-xs mt-1"
          >
            Load sample files
          </button>
        </div>
      ) : visibleDocs.length === 0 ? (
        <div className="rounded-2xl border border-hairline px-4 py-6 text-center space-y-2">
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
        <ul className="divide-y divide-hairline border-y border-hairline -mx-1" data-testid="files-list">
          {visibleDocs.map((doc) => (
            <FileRow
              key={doc.id}
              doc={doc}
              menuOpen={openMenuId === doc.id}
              renaming={renamingId === doc.id}
              onPreview={() => setPreviewDocId(doc.id)}
              onToggleMenu={() => setOpenMenuId((id) => (id === doc.id ? null : doc.id))}
              onCloseMenu={() => setOpenMenuId(null)}
              onStartRename={() => {
                setOpenMenuId(null);
                setRenamingId(doc.id);
              }}
              onCancelRename={() => setRenamingId(null)}
              onRename={(name) => handleRename(doc.id, name)}
              onToggleConfidential={() => handleSensitivityToggle(doc.id)}
              onReindex={() => handleReindex(doc.id)}
              onRemove={() => handleRemove(doc.id)}
              onFixParse={() => handleFixParse(doc.id)}
              onMention={
                onMentionFile
                  ? () => {
                      onMentionFile(doc.id);
                      setOpenMenuId(null);
                    }
                  : undefined
              }
            />
          ))}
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
                previewDoc.sensitivity === 'confidential' ? 'Confidential' : 'On this device'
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
                  Add a readable version
                </button>
              </div>
            )}

            <dl className="divide-y divide-hairline border-y border-hairline text-xs">
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="text-muted">Pages</dt>
                <dd className="text-ink tabular-nums">
                  {previewDoc.status === 'parse_failed'
                    ? 'Needs text scan'
                    : `${formatNumber(previewDoc.pages)} pages`}
                </dd>
              </div>
              {typeof previewDoc.chunkCount === 'number' && (
                <div className="py-2.5 flex items-baseline justify-between gap-4">
                  <dt className="text-muted">Chunks</dt>
                  <dd className="text-ink tabular-nums">{formatNumber(previewDoc.chunkCount)}</dd>
                </div>
              )}
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="text-muted">Privacy</dt>
                <dd className={previewDoc.sensitivity === 'confidential' ? 'font-medium text-ink' : 'text-ink'}>
                  {previewDoc.sensitivity === 'confidential'
                    ? 'Confidential — locked on this device'
                    : previewDoc.sensitivity === 'internal'
                      ? 'Team — device first, cloud if large'
                      : 'Open — device or cloud'}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="text-muted">Last indexed</dt>
                <dd className="text-ink tabular-nums">{formatDateTime(previewDoc.lastIndexedAt)}</dd>
              </div>
              {previewDoc.keywords.length > 0 && (
                <div className="py-2.5 flex items-baseline justify-between gap-4">
                  <dt className="text-muted shrink-0">Topics</dt>
                  <dd className="text-right text-ink">{previewDoc.keywords.slice(0, 6).join(' · ')}</dd>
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
                <span>Re-index on this device</span>
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function SortMenu({ sort, onChange }: { sort: FileSort; onChange: (sort: FileSort) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Sort files, ${FILE_SORT_LABEL[sort]}`}
        onClick={() => setOpen((v) => !v)}
        className="btn-press inline-flex items-center h-8 px-2 rounded-lg text-[11px] font-medium text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer"
      >
        {FILE_SORT_LABEL[sort]}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 min-w-[8rem] rounded-xl border border-hairline bg-surface py-1"
          style={{ boxShadow: 'var(--plg-shadow-elev-1)' }}
        >
          {(['recent', 'name', 'size'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={sort === id}
              onClick={() => {
                onChange(id);
                setOpen(false);
              }}
              className={`btn-press w-full text-left px-3 py-1.5 text-[12px] bg-transparent border-0 cursor-pointer ${
                sort === id ? 'text-ink font-medium bg-subtle' : 'text-muted hover:text-ink hover:bg-subtle'
              }`}
            >
              {FILE_SORT_LABEL[id]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FileRow({
  doc,
  menuOpen,
  renaming,
  onPreview,
  onToggleMenu,
  onCloseMenu,
  onStartRename,
  onCancelRename,
  onRename,
  onToggleConfidential,
  onReindex,
  onRemove,
  onFixParse,
  onMention,
}: {
  doc: KnowledgeDocument;
  menuOpen: boolean;
  renaming: boolean;
  onPreview: () => void;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onRename: (name: string) => void;
  onToggleConfidential: () => void;
  onReindex: () => void;
  onRemove: () => void;
  onFixParse: () => void;
  onMention?: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState(doc.name);
  const rootRef = useRef<HTMLLIElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const Icon = doc.type === 'Sheet' || doc.type === 'CSV' ? TableIcon : FileIcon;
  const isConfidential = doc.sensitivity === 'confidential';
  const notReady = doc.status !== 'indexed';

  useEffect(() => {
    if (renaming) {
      setDraft(doc.name);
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [renaming, doc.name]);

  useEffect(() => {
    if (!menuOpen) {
      setConfirmDelete(false);
      return;
    }
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onCloseMenu();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMenu();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen, onCloseMenu]);

  return (
    <li
      ref={rootRef}
      data-testid="file-row"
      data-file-id={doc.id}
      className="relative py-2.5 px-1 flex items-start gap-2.5 min-w-0"
    >
      <Icon
        size={16}
        className="shrink-0 mt-0.5 text-muted"
        filled={false}
      />
      <div className="min-w-0 flex-1">
        {renaming ? (
          <input
            ref={inputRef}
            aria-label={`Rename ${doc.name}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => onRename(draft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onRename(draft);
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                onCancelRename();
              }
            }}
            className="inset-well w-full min-h-[32px] px-2 text-sm font-medium text-ink"
          />
        ) : (
          <button
            type="button"
            onClick={onPreview}
            title={doc.name}
            translate="no"
            className="block max-w-full text-left text-sm font-medium text-ink hover:underline truncate bg-transparent border-0 p-0 cursor-pointer"
          >
            {doc.name}
          </button>
        )}
        <p className="text-[11px] text-smoke tabular-nums truncate leading-5">{formatFileMeta(doc)}</p>
        <div className="flex flex-wrap items-center gap-1 mt-1">
          {isConfidential && (
            <span className="inline-flex items-center gap-0.5 h-5 px-1.5 rounded-full bg-subtle text-[10px] font-medium text-muted border border-hairline">
              <LockIcon size={10} filled />
              Confidential
            </span>
          )}
          {notReady && (
            <span
              className={`inline-flex items-center h-5 px-1.5 rounded-full text-[10px] font-medium border ${
                doc.status === 'parse_failed'
                  ? 'text-danger border-danger/35 bg-ember-hush'
                  : 'text-muted border-hairline bg-subtle'
              }`}
            >
              {doc.status === 'parse_failed' ? 'Needs fix' : 'Reading'}
            </span>
          )}
        </div>
        {doc.status === 'parse_failed' && (
          <div className="mt-2 rounded-xl border border-hairline bg-subtle/60 p-2.5 space-y-2">
            <p className="text-xs text-ink flex items-start gap-1.5 leading-snug">
              <AlertIcon size={13} className="shrink-0 mt-0.5 text-muted" />
              <span>{doc.parseError}</span>
            </p>
            <button
              type="button"
              onClick={onFixParse}
              className="btn-secondary text-xs min-h-[30px] py-1 px-2.5"
            >
              Add a readable version
            </button>
          </div>
        )}
      </div>

      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={`Actions for ${doc.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={onToggleMenu}
          className="btn-press inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer"
        >
          <MenuDotsIcon size={16} />
        </button>
        {menuOpen && (
          <div
            id={menuId}
            role="menu"
            className="absolute right-0 top-full z-40 mt-1 min-w-[11.5rem] rounded-xl border border-hairline bg-surface py-1"
            style={{ boxShadow: 'var(--plg-shadow-elev-1)' }}
          >
            {confirmDelete ? (
              <div className="px-3 py-2 space-y-2">
                <p className="text-[12px] text-ink leading-snug">
                  Remove <span translate="no">{doc.name}</span> from this device?
                </p>
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="btn-press h-7 px-2 rounded-md text-[11px] font-medium text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onRemove}
                    className="btn-press h-7 px-2 rounded-md text-[11px] font-medium text-danger hover:bg-ember-hush bg-transparent border-0 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : (
              <>
                <MenuItem label="Rename" onClick={onStartRename} />
                <MenuItem
                  label={isConfidential ? 'Remove confidential' : 'Mark confidential'}
                  onClick={onToggleConfidential}
                />
                <MenuItem label="Re-index" onClick={onReindex} />
                {onMention && (
                  <MenuItem
                    label="Mention in chat"
                    disabled={doc.status !== 'indexed'}
                    onClick={onMention}
                  />
                )}
                <MenuItem label="Delete" danger onClick={() => setConfirmDelete(true)} />
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function MenuItem({
  label,
  onClick,
  danger,
  disabled,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`btn-press w-full text-left px-3 py-1.5 text-[12px] bg-transparent border-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        danger ? 'text-danger hover:bg-ember-hush font-medium' : 'text-ink hover:bg-subtle font-medium'
      }`}
    >
      {label}
    </button>
  );
}
