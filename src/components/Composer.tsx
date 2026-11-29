import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import type { KnowledgeDocument } from '../types';
import { formatBytes, formatNumber } from '../utils/format';
import { HiddenFileInput } from './HiddenFileInput';
import {
  ArrowUpIcon,
  AtIcon,
  CloseIcon,
  FileIcon,
  LockIcon,
  PaperclipIcon,
  StopIcon,
  TableIcon,
} from './Icons';

interface ComposerProps {
  assistantName: string;
  companyName?: string;
  value: string;
  onChange: (value: string) => void;
  documents: KnowledgeDocument[];
  mentionedDocIds: string[];
  onMentionedDocIdsChange: (nextIds: string[]) => void;
  privateMode: boolean;
  onPrivateModeChange: (next: boolean) => void;
  onSubmit: () => void;
  isBusy: boolean;
  onCancel?: () => void;
  errorText?: string | null;
  disabled?: boolean;
  askLabel?: string;
  placeholder?: string;
  onUploadFiles?: (files: File[]) => Promise<KnowledgeDocument[]>;
}

export function Composer({
  assistantName,
  companyName,
  value,
  onChange,
  documents,
  mentionedDocIds,
  onMentionedDocIdsChange,
  privateMode,
  onPrivateModeChange,
  onSubmit,
  isBusy,
  onCancel,
  errorText,
  disabled = false,
  askLabel,
  placeholder,
  onUploadFiles,
}: ComposerProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [manualMenuOpen, setManualMenuOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [readingFiles, setReadingFiles] = useState(false);
  const [failedUploads, setFailedUploads] = useState<KnowledgeDocument[]>([]);

  const indexedDocs = useMemo(
    () => documents.filter((d) => d.status === 'indexed'),
    [documents]
  );

  const mentionedDocs = useMemo(
    () =>
      mentionedDocIds
        .map((id) => documents.find((d) => d.id === id))
        .filter((d): d is KnowledgeDocument => Boolean(d)),
    [documents, mentionedDocIds]
  );

  const menuOpen = manualMenuOpen || mentionQuery !== null;

  const filteredDocs = useMemo(() => {
    const q = (mentionQuery ?? '').trim().toLowerCase();
    return indexedDocs.filter((doc) => {
      if (mentionedDocIds.includes(doc.id)) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [indexedDocs, mentionedDocIds, mentionQuery]);

  useEffect(() => {
    setActiveIndex(0);
  }, [mentionQuery, menuOpen, filteredDocs.length]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (formRef.current && !formRef.current.contains(e.target as Node)) {
        setManualMenuOpen(false);
        setMentionQuery(null);
        setMentionStart(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const detectAtMention = (nextValue: string, cursorPos: number | null) => {
    const pos = cursorPos ?? nextValue.length;
    const beforeCursor = nextValue.slice(0, pos);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/);
    if (match) {
      const token = match[1] ?? '';
      const atIdx = pos - token.length - 1;
      setMentionStart(atIdx);
      setMentionQuery(token);
      setManualMenuOpen(false);
    } else {
      setMentionStart(null);
      setMentionQuery(null);
    }
  };

  const selectMention = (doc: KnowledgeDocument) => {
    if (!mentionedDocIds.includes(doc.id)) {
      onMentionedDocIdsChange([...mentionedDocIds, doc.id]);
    }
    if (mentionStart !== null && mentionQuery !== null) {
      const endPos = mentionStart + 1 + mentionQuery.length;
      const before = value.slice(0, mentionStart);
      const after = value.slice(endPos).replace(/^\s*/, '');
      const joined = before && after ? `${before.trimEnd()} ${after}` : `${before}${after}`;
      onChange(joined);
    }
    setMentionStart(null);
    setMentionQuery(null);
    setManualMenuOpen(false);
    textareaRef.current?.focus();
  };

  const removeMention = (docId: string) => {
    onMentionedDocIdsChange(mentionedDocIds.filter((id) => id !== docId));
    textareaRef.current?.focus();
  };

  const stageFiles = (list: FileList | null) => {
    if (!list || list.length === 0 || !onUploadFiles || disabled || isBusy) return;
    setReadingFiles(true);
    void onUploadFiles(Array.from(list))
      .then((docs) => {
        setFailedUploads((prev) => [...prev, ...docs.filter((d) => d.status === 'parse_failed')]);
      })
      .finally(() => setReadingFiles(false));
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isBusy || disabled) return;
    if (!value.trim() && mentionedDocIds.length === 0) {
      textareaRef.current?.focus();
      return;
    }
    setManualMenuOpen(false);
    setMentionQuery(null);
    setMentionStart(null);
    onSubmit();
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleFormSubmit}
      onDragOver={(e: DragEvent<HTMLFormElement>) => {
        if (!onUploadFiles) return;
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e: DragEvent<HTMLFormElement>) => {
        if (!onUploadFiles) return;
        e.preventDefault();
        setIsDragging(false);
        stageFiles(e.dataTransfer.files);
      }}
      className={`relative astryx-composer shadow-none px-4 pt-3 pb-2.5 ${
        isDragging ? 'border-accent bg-subtle/80' : ''
      }`}
      noValidate
    >
      {onUploadFiles && (
        <HiddenFileInput
          id="composer-file-input"
          label="Attach files"
          onFiles={stageFiles}
          disabled={disabled || isBusy || readingFiles}
        />
      )}
      {/* Floating Astryx @ File Mention Popover */}
      {menuOpen && (
        <div
          role="listbox"
          aria-label="Mention a company file"
          className="absolute bottom-full left-0 right-0 mb-2 z-30 sheet-surface rounded-2xl overflow-hidden max-h-[260px] flex flex-col"
        >
          <div className="px-3.5 py-2 border-b border-hairline flex items-center justify-between gap-2 bg-subtle/60">
            <span className="text-xs font-medium text-muted">
              {mentionQuery ? `Matching “@${mentionQuery}”` : 'Mention a file to scope this answer'}
            </span>
            <span className="text-[11px] font-mono text-smoke">↑↓ · Enter</span>
          </div>

          {filteredDocs.length === 0 ? (
            <p className="px-3.5 py-4 text-xs text-muted text-center">
              {indexedDocs.length === mentionedDocIds.length
                ? 'All indexed files are already mentioned.'
                : 'No matching indexed files found.'}
            </p>
          ) : (
            <div className="overflow-y-auto p-1.5 space-y-0.5">
              {filteredDocs.map((doc, idx) => {
                const Icon = doc.type === 'Sheet' || doc.type === 'CSV' ? TableIcon : FileIcon;
                const isConfidential = doc.sensitivity === 'confidential';
                const highlighted = idx === activeIndex;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="option"
                    aria-selected={highlighted}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectMention(doc);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer border-0 ${
                      highlighted ? 'bg-graphite text-ink' : 'bg-transparent text-ink hover:bg-subtle'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        size={15}
                        filled={isConfidential}
                        className={`shrink-0 ${isConfidential ? 'text-danger' : 'text-muted'}`}
                      />
                      <span className="text-xs font-medium truncate" translate="no">
                        {doc.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
                      <span className="text-smoke">{formatNumber(doc.pages)}p</span>
                      {isConfidential && (
                        <span className="inline-flex items-center gap-0.5 text-danger">
                          <LockIcon size={11} filled />
                          <span>Locked</span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <label htmlFor="assistant-question-input" className="sr-only">
        {askLabel ?? `Ask ${assistantName} about your files`}
      </label>

      {/* Mentioned File Attachments inside the Composer */}
      {mentionedDocs.length > 0 && (
        <div
          aria-label="Mentioned files"
          className="flex flex-wrap items-center gap-1.5 pb-2"
        >
          {mentionedDocs.map((doc) => {
            const Icon = doc.type === 'Sheet' || doc.type === 'CSV' ? TableIcon : FileIcon;
            const isConfidential = doc.sensitivity === 'confidential';
            return (
              <span
                key={doc.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs max-w-full ${
                  isConfidential
                    ? 'border-danger/35 bg-ember-hush text-danger'
                    : 'border-hairline bg-subtle text-ink'
                }`}
              >
                <Icon size={13} filled={isConfidential} className="shrink-0" />
                <span className="truncate max-w-[200px] font-medium" translate="no">
                  @{doc.name}
                </span>
                <button
                  type="button"
                  onClick={() => removeMention(doc.id)}
                  aria-label={`Remove ${doc.name} mention`}
                  className="inline-flex items-center justify-center h-4 w-4 rounded text-muted hover:text-ink bg-transparent border-0 cursor-pointer shrink-0"
                >
                  <CloseIcon size={11} />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {(readingFiles || failedUploads.length > 0) && (
        <div className="flex flex-wrap gap-1.5 pb-2" aria-live="polite">
          {readingFiles && (
            <span className="inline-flex items-center rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs text-muted">
              Reading files on this device…
            </span>
          )}
          {failedUploads.map((file) => (
            <span
              key={file.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-danger/35 bg-ember-hush px-2.5 py-1 text-xs text-danger max-w-full"
              title={file.parseError}
            >
              <FileIcon size={13} className="shrink-0" />
              <span className="truncate max-w-[140px]" translate="no">
                {file.name}
              </span>
              <span className="font-mono text-[11px] shrink-0 tabular-nums">
                {formatBytes(file.sizeBytes)}
              </span>
              <span className="text-[11px] shrink-0">can’t read</span>
              <button
                type="button"
                onClick={() => setFailedUploads((prev) => prev.filter((item) => item.id !== file.id))}
                aria-label={`Dismiss ${file.name}`}
                className="inline-flex items-center justify-center h-4 w-4 rounded bg-transparent border-0 cursor-pointer text-danger"
              >
                <CloseIcon size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        id="assistant-question-input"
        name="question"
        rows={2}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          detectAtMention(e.target.value, e.target.selectionStart);
        }}
        onClick={(e) => {
          detectAtMention(e.currentTarget.value, e.currentTarget.selectionStart);
        }}
        onKeyDown={(e) => {
          if (menuOpen && filteredDocs.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => (i + 1) % filteredDocs.length);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => (i - 1 + filteredDocs.length) % filteredDocs.length);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              selectMention(filteredDocs[activeIndex] ?? filteredDocs[0]);
              return;
            }
          }
          if (menuOpen && e.key === 'Escape') {
            e.preventDefault();
            setManualMenuOpen(false);
            setMentionQuery(null);
            setMentionStart(null);
            return;
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!isBusy && !disabled && (value.trim() || mentionedDocIds.length > 0)) {
              onSubmit();
            }
          }
        }}
        disabled={disabled}
        placeholder={
          isDragging
            ? 'Release to add files…'
            : (placeholder ?? `Message ${assistantName} or type @ to mention a file…`)
        }
        aria-describedby={errorText ? 'composer-error' : undefined}
        className="w-full bg-transparent border-0 px-1 pb-2 text-[15px] text-ink placeholder:text-smoke resize-none focus:outline-none min-h-[52px]"
      />

      {errorText && (
        <p id="composer-error" className="px-1 pb-2 text-xs text-danger font-medium">
          {errorText}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          {onUploadFiles && (
            <label
              htmlFor="composer-file-input"
              className="btn-press inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-hairline bg-subtle text-muted hover:text-ink hover:border-edge text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <PaperclipIcon size={14} />
              <span>Attach</span>
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              setManualMenuOpen((open) => !open);
              setMentionQuery(null);
              setMentionStart(null);
            }}
            aria-expanded={menuOpen}
            aria-haspopup="listbox"
            className={`btn-press inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border text-xs font-medium cursor-pointer whitespace-nowrap ${
              menuOpen || mentionedDocs.length > 0
                ? 'bg-graphite text-ink border-edge'
                : 'bg-subtle text-muted border-hairline hover:text-ink hover:border-edge'
            }`}
          >
            <AtIcon size={14} />
            <span>
              {mentionedDocs.length > 0 ? `Files (${mentionedDocs.length})` : 'Mention file'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={privateMode}
            onClick={() => onPrivateModeChange(!privateMode)}
            className={`btn-press inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border text-xs font-medium cursor-pointer whitespace-nowrap ${
              privateMode
                ? 'bg-accent text-accent-ink border-accent'
                : 'bg-subtle text-muted border-hairline hover:text-ink hover:border-edge'
            }`}
          >
            <LockIcon size={14} filled={privateMode} />
            <span>{privateMode ? 'Private: device only' : 'Private mode'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isBusy && onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Stop reply"
              className="btn-press inline-flex items-center justify-center h-9 w-9 rounded-full bg-accent text-accent-ink border-0 cursor-pointer"
            >
              <StopIcon size={14} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={isBusy || disabled || (!value.trim() && mentionedDocIds.length === 0)}
              aria-label={`Ask ${assistantName}`}
              className="btn-press inline-flex items-center justify-center h-9 w-9 rounded-full bg-accent text-accent-ink border-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <ArrowUpIcon size={16} />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
