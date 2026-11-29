import { useState } from 'react';
import type { ChatMessageItem } from '../types';
import { formatDuration } from '../utils/format';
import { Avatar } from './Avatar';
import { CheckIcon, CopyIcon, FileIcon, LockIcon } from './Icons';
import { OriginBadge } from './OriginBadge';

interface ChatMessageProps {
  message: ChatMessageItem;
  assistantName: string;
  assistantAvatarSeed?: string;
  userName?: string;
  isOffline?: boolean;
  onInspectWhy?: (message: ChatMessageItem) => void;
}

export function ChatMessage({
  message,
  assistantName,
  assistantAvatarSeed,
  userName = 'Chidi Okafor',
  isOffline = false,
  onInspectWhy,
}: ChatMessageProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
    } catch {
      // Ignore sandbox clipboard restriction
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (message.role === 'user') {
    return (
      <article className="flex flex-col items-end gap-1.5">
        {message.mentionedDocs && message.mentionedDocs.length > 0 && (
          <div className="flex flex-wrap justify-end gap-x-2.5 gap-y-1 pr-8 text-xs font-mono text-muted max-w-[85%]">
            {message.mentionedDocs.map((doc) => (
              <span
                key={doc.id}
                className={`inline-flex items-center gap-1 min-w-0 ${
                  doc.sensitivity === 'confidential' ? 'text-danger' : 'text-muted'
                }`}
              >
                {doc.sensitivity === 'confidential' ? (
                  <LockIcon size={11} filled className="shrink-0" />
                ) : (
                  <FileIcon size={11} className="shrink-0" />
                )}
                <span className="truncate max-w-[220px]" translate="no">
                  @{doc.name}
                </span>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 max-w-[90%] sm:max-w-[78%]">
          <div className="rounded-[20px] bg-graphite px-4 py-2.5 text-ink min-w-0">
            <p className="text-[14px] leading-relaxed break-words">{message.text}</p>
          </div>
          <Avatar name={userName} size="xs" className="mb-1" />
        </div>
        {message.privateMode && (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-smoke pr-8">
            <LockIcon size={11} filled />
            <span>Private mode</span>
          </span>
        )}
      </article>
    );
  }

  return (
    <article
      className="space-y-2.5"
      aria-live={message.streaming ? 'polite' : undefined}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center gap-2 min-w-0">
          <Avatar
            name={assistantName}
            size="xs"
            tone="assistant"
            seed={assistantAvatarSeed}
            status={message.streaming ? 'busy' : isOffline ? 'offline' : 'online'}
          />
          <span className="text-xs font-semibold text-ink" translate="no">
            {assistantName}
          </span>
        </div>
        {message.decision && !message.streaming && (
          <OriginBadge origin={message.decision.origin} />
        )}
        {message.streaming && (
          <span className="text-xs font-mono text-smoke inline-flex items-center gap-1.5">
            <span className="typing-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>{message.text ? 'Replying…' : 'Typing…'}</span>
          </span>
        )}
      </div>

      <p className="text-[14px] text-ink leading-[1.65] break-words max-w-[65ch] pl-8 whitespace-pre-line">
        {message.text}
        {message.streaming && !message.text && (
          <span className="typing-dots typing-dots-lg" aria-label="Typing">
            <span />
            <span />
            <span />
          </span>
        )}
        {message.streaming && message.text && (
          <span
            aria-hidden="true"
            className="inline-block w-1.5 h-4 align-middle ml-1 bg-accent"
          />
        )}
      </p>

      {/* Unboxed inline source citations */}
      {!message.streaming && message.sources && message.sources.length > 0 && (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted pt-0.5 pl-8">
          <span className="font-mono text-smoke shrink-0">Sources</span>
          {message.sources.map((src, index) => (
            <span
              key={`${src.docId}-${src.locator}-${index}`}
              className="inline-flex items-baseline gap-1 min-w-0 max-w-full"
            >
              {index > 0 && (
                <span aria-hidden="true" className="text-edge mr-1">
                  ·
                </span>
              )}
              <span className="text-ink font-medium truncate" translate="no">
                {src.docName}
              </span>
              <span className="font-mono text-smoke shrink-0" translate="no">
                ({src.locator})
              </span>
            </span>
          ))}
        </div>
      )}

      {!message.streaming && message.decision && (
        <div className="flex items-center gap-2.5 text-xs font-mono text-smoke pt-0.5 pl-8 flex-wrap">
          <span className="tabular-nums">
            {typeof message.durationMs === 'number'
              ? `Answered in ${formatDuration(message.durationMs)}`
              : 'Routed by workspace policy'}
          </span>
          <span aria-hidden="true" className="text-edge">
            ·
          </span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="btn-press inline-flex items-center gap-1 min-h-[32px] -my-1.5 font-sans text-xs link-inline bg-transparent border-0 cursor-pointer"
          >
            {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {onInspectWhy && (
            <>
              <span aria-hidden="true" className="text-edge">
                ·
              </span>
              <button
                type="button"
                onClick={() => onInspectWhy(message)}
                className="btn-press inline-flex items-center min-h-[32px] -my-1.5 font-sans text-xs link-inline bg-transparent border-0 cursor-pointer"
              >
                Why here?
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
