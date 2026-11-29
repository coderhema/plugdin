import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import type { Policy } from '../services/ai/types';
import { addFiles } from '../services/knowledge/addFiles';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';
import { HiddenFileInput } from './HiddenFileInput';
import { useAppStore } from '../state/AppStore';
import type { KnowledgeDocument } from '../types';
import { formatBytes } from '../utils/format';
import { Avatar, DEFAULT_PIXEL_AVATAR_SEED, generateRandomAvatarSeed } from './Avatar';
import {
  ArrowRightIcon,
  ArrowUpIcon,
  BuildingIcon,
  CheckIcon,
  CloseIcon,
  FileIcon,
  LockIcon,
  MoonIcon,
  PaperclipIcon,
  ShuffleIcon,
  SunIcon,
  TableIcon,
} from './Icons';
import { ScenarioPicker } from './ScenarioPicker';
import { SiteFooter } from './SiteFooter';
import { Toast } from './Toast';
import { SCENARIOS } from '../scenarios';
import type { ScenarioId } from '../types';
import { AccountChip } from './AccountChip';

interface SetupDraft {
  companyName: string;
  assistantName: string;
  location: string;
  jobLine: string;
  policyMode: Policy['mode'];
  uploadedDocs: KnowledgeDocument[];
  useSampleData: boolean;
  avatarSeed: string;
}

interface SetupMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  attachedNames?: string[];
  showBlueprint?: boolean;
}

function cleanPhrase(raw: string): string {
  return raw
    .replace(/^(the|our|my|a|an)\s+/i, '')
    .replace(/[.,;!?]+$/g, '')
    .trim();
}

function parseSetupDetails(text: string, current: SetupDraft, scenario: ScenarioId): {
  next: SetupDraft;
  extracted: string[];
} {
  const next: SetupDraft = { ...current };
  const extracted: string[] = [];
  const lower = text.toLowerCase();

  if (scenario === 'personal') {
    const personalPatterns = [
      /(?:these are(?: my)?|this is(?: my)?|my)\s+([A-Za-z0-9&'’ -]{3,40}?)(?:\s*[.,]|$|\s+call|\s+name)/i,
      /(?:files are|notes are|workspace is)\s+([A-Za-z0-9&'’ -]{3,40})/i,
    ];
    for (const pat of personalPatterns) {
      const m = text.match(pat);
      if (m?.[1]) {
        const candidate = cleanPhrase(m[1]);
        if (candidate.length >= 3) {
          next.companyName = candidate.charAt(0).toUpperCase() + candidate.slice(1);
          next.useSampleData = false;
          extracted.push('business');
          break;
        }
      }
    }
  }

  // Optional sample: only when the user clearly asks for Okafor Freight
  if (lower.includes('okafor')) {
    next.companyName = 'Okafor Freight';
    next.useSampleData = true;
    extracted.push('business');
  } else if (extracted.length === 0) {
    const companyPatterns = [
      /(?:we are|we're|we run|company is|business is|business name(?: is)?|company name(?: is)?|set up|setup|for)\s+([A-Z][A-Za-z0-9&'’-]*(?:\s+[A-Z&][A-Za-z0-9&'’-]*){0,3})/,
      /(?:business|company)\s*[:=-]\s*([A-Za-z0-9&'’ -]{2,40})/i,
    ];
    for (const pat of companyPatterns) {
      const m = text.match(pat);
      if (m?.[1]) {
        const candidate = cleanPhrase(
          m[1].split(/\b(?:in|with|call|name|named|assistant|agent|to|for|and)\b/i)[0] ?? ''
        );
        if (candidate.length >= 2 && !/^plugd/i.test(candidate)) {
          next.companyName = candidate;
          next.useSampleData = false;
          extracted.push('business');
          break;
        }
      }
    }
  }

  // Extract custom assistant / agent name
  const agentPatterns = [
    /(?:call (?:our |the |my )?(?:assistant|agent|bot)|name (?:our |the |my |her |him )?(?:assistant|agent|bot)?|rename (?:the )?(?:assistant|agent) to|with (?:assistant|agent)|assistant(?: name)?(?: is)?|agent(?: name)?(?: is)?)\s*[:=-]?\s*["'“]?([A-Z][A-Za-z0-9-]{1,20})["'”]?/i,
    /\bnamed\s+["'“]?([A-Z][A-Za-z0-9-]{1,20})["'”]?/i,
  ];
  for (const pat of agentPatterns) {
    const m = text.match(pat);
    if (m?.[1]) {
      const rawName = cleanPhrase(m[1]);
      if (rawName && !/^(our|the|to|for|and|in|on|with|business|company)$/i.test(rawName)) {
        next.assistantName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
        extracted.push('assistant');
        break;
      }
    }
  }

  // If user answered a direct single-word/short follow-up when one field was missing
  const trimmed = text.trim();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  if (extracted.length === 0 && wordCount > 0 && wordCount <= 4) {
    if (!next.companyName) {
      next.companyName = cleanPhrase(trimmed);
      next.useSampleData = false;
      extracted.push('business');
    } else if (!next.assistantName) {
      const firstWord = cleanPhrase(trimmed.split(/\s+/)[0] ?? '');
      if (firstWord) {
        next.assistantName = firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
        extracted.push('assistant');
      }
    }
  }

  // Location extraction
  const locMatch = text.match(/\bin\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)?)/);
  if (locMatch?.[1]) {
    next.location = cleanPhrase(locMatch[1]);
  }

  // Privacy preference
  if (
    lower.includes('device only') ||
    lower.includes('strictly on this device') ||
    lower.includes('strict') ||
    lower.includes('offline') ||
    lower.includes('patient') ||
    lower.includes('contracts on-device')
  ) {
    next.policyMode = 'device_only';
    extracted.push('privacy');
  } else if (lower.includes('always cloud')) {
    next.policyMode = 'always_cloud';
    extracted.push('privacy');
  }

  // Capture focus / job line if user described what the assistant should help with
  const focusMatch = text.match(/(?:to answer|to help with|for)\s+([^.?!]{6,110})/i);
  if (focusMatch?.[1]) {
    next.jobLine = `Answers questions about ${cleanPhrase(focusMatch[1])} from ${
      next.companyName || 'your business'
    } files.`;
  }

  return { next, extracted };
}

export function EntrySetupPage() {
  const { completeBusinessSetup, darkMode, setDarkMode, scenario, setScenario, switchUseCase } = useAppStore();

  const [draft, setDraft] = useState<SetupDraft>(() => ({
    companyName: '',
    assistantName: '',
    location: '',
    jobLine: '',
    policyMode: 'device_first',
    uploadedDocs: [],
    useSampleData: false,
    avatarSeed: DEFAULT_PIXEL_AVATAR_SEED,
  }));

  const spec = scenario ? SCENARIOS[scenario] : SCENARIOS.business;

  const shuffleAvatar = () => {
    setDraft((d) => ({
      ...d,
      avatarSeed: generateRandomAvatarSeed(d.assistantName || 'plugdin'),
    }));
  };

  const [messages, setMessages] = useState<SetupMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<KnowledgeDocument[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const isZeroState = messages.length === 0;

  useEffect(() => {
    if (!isZeroState) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isZeroState]);

  const [readingFiles, setReadingFiles] = useState(false);

  const stageFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setReadingFiles(true);
    void addFiles(Array.from(files))
      .then((docs) => setPendingFiles((prev) => [...prev, ...docs]))
      .finally(() => setReadingFiles(false));
  };

  const handleDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsDragging(false);
    stageFiles(e.dataTransfer.files);
  };

  const handleSend = (overrideText?: string) => {
    const raw = (overrideText ?? inputText).trim();
    if (!raw && pendingFiles.length === 0) {
      textareaRef.current?.focus();
      return;
    }

    const attachedNow = [...pendingFiles];
    const mergedDocs = [...attachedNow, ...draft.uploadedDocs];
    const baseDraft: SetupDraft = { ...draft, uploadedDocs: mergedDocs };

    const isGreetingOnly =
      attachedNow.length === 0 &&
      /^(hi|hello|hey|howdy|yo|hiya|good morning|good afternoon|good evening|greetings|whats up|what's up)[!.,\s]*$/i.test(
        raw
      );

    if (isGreetingOnly) {
      setInputText('');
      setMessages((prev) => [
        ...prev,
        { id: `su-${Date.now()}`, role: 'user', text: raw },
        {
          id: `sa-${Date.now() + 1}`,
          role: 'assistant',
          text: spec.greetingReply,
          showBlueprint: false,
        },
      ]);
      return;
    }

    const next = raw && scenario ? parseSetupDetails(raw, baseDraft, scenario).next : baseDraft;

    setDraft(next);
    setInputText('');
    setPendingFiles([]);

    const userMsg: SetupMessage = {
      id: `su-${Date.now()}`,
      role: 'user',
      text: raw || `Plugged in ${attachedNow.length} ${attachedNow.length === 1 ? 'file' : 'files'}.`,
      attachedNames: attachedNow.map((d) => d.name),
    };

    let replyText = '';
    if (next.companyName && next.assistantName) {
      replyText = `All set. I’ve configured ${next.companyName} with ${next.assistantName} as your assistant${
        next.policyMode === 'device_only'
          ? ' on strict device-only privacy'
          : ' with smart device-first routing'
      }${
        next.uploadedDocs.length > 0
          ? ` and plugged in ${next.uploadedDocs.length} ${
              next.uploadedDocs.length === 1 ? 'file' : 'files'
            }`
          : next.useSampleData
            ? ' and loaded the Okafor Freight sample files'
            : ''
      }. Review the setup below, drop more files anytime, or launch your workspace.`;
    } else if (next.companyName && !next.assistantName) {
      replyText = `Got it, ${next.companyName}. What should your assistant be called? For example Tola, Zara or Ada.`;
    } else if (!next.companyName && next.assistantName) {
      replyText =
        scenario === 'personal'
          ? `${next.assistantName} it is. What should we call these files? For example Study notes or Household papers.`
          : `${next.assistantName} it is. What’s your business name?`;
    } else {
      replyText = `I’ve queued your ${
        attachedNow.length === 1 ? 'file' : 'files'
      }. ${spec.greetingReply}`;
    }

    const botMsg: SetupMessage = {
      id: `sa-${Date.now() + 1}`,
      role: 'assistant',
      text: replyText,
      showBlueprint: true,
    };

    setMessages((prev) => [...prev, userMsg, botMsg]);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleSend();
  };

  const handleLaunch = () => {
    completeBusinessSetup({
      companyName: draft.companyName.trim() || spec.defaultWorkspaceName,
      assistantName: draft.assistantName.trim() || spec.defaultAssistantName,
      location: draft.location,
      jobLine: draft.jobLine,
      policyMode: draft.policyMode,
      uploadedDocs: [...pendingFiles, ...draft.uploadedDocs].filter((d, i, arr) => arr.findIndex((x) => x.id === d.id) === i),
      useSampleData: draft.useSampleData,
      avatarSeed: draft.avatarSeed,
      scenario: scenario ?? 'business',
    });
  };

  const handleSkipDemo = () => {
    completeBusinessSetup({
      companyName: 'Okafor Freight',
      assistantName: 'Ada',
      location: 'Lagos',
      jobLine: 'Answers dispatch, customs, and rate-card questions from Okafor Freight files.',
      policyMode: 'device_first',
      uploadedDocs: [],
      useSampleData: true,
      avatarSeed: draft.avatarSeed,
      scenario: 'business',
    });
  };

  const composerElement = (
    <form
      data-tour="composer"
      onSubmit={handleFormSubmit}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      noValidate
      className={`relative astryx-composer px-4 pt-3.5 pb-2.5 ${
        isDragging ? 'border-accent bg-subtle/80' : ''
      }`}
    >
      <HiddenFileInput
        id="setup-file-input"
        inputRef={fileInputRef}
        label="Drop or attach files"
        onFiles={stageFiles}
        disabled={readingFiles}
      />

      <label htmlFor="setup-chat-input" className="sr-only">
        {spec.composerLabel}
      </label>

      {(pendingFiles.length > 0 || readingFiles) && (
        <div className="flex flex-wrap gap-1.5 pb-2.5" aria-live="polite">
          {readingFiles && (
            <span className="inline-flex items-center rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs text-muted">
              Reading files on this device…
            </span>
          )}
          {pendingFiles.map((file) => {
            const Icon = file.type === 'Sheet' || file.type === 'CSV' ? TableIcon : FileIcon;
            return (
              <span
                key={file.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs text-ink max-w-full"
              >
                <Icon size={13} className="text-muted shrink-0" />
                <span className="truncate max-w-[180px]" translate="no">
                  {file.name}
                </span>
                <span className="font-mono text-[11px] text-smoke shrink-0 tabular-nums">
                  {formatBytes(file.sizeBytes)}
                </span>
                {file.status === 'parse_failed' && (
                  <span className="text-[11px] text-danger shrink-0" title={file.parseError}>
                    can’t read
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void knowledgeBase.removeDocument(file.id);
                    setPendingFiles((prev) => prev.filter((item) => item.id !== file.id));
                    setDraft((d) => ({
                      ...d,
                      uploadedDocs: d.uploadedDocs.filter((item) => item.id !== file.id),
                    }));
                  }}
                  aria-label={`Remove ${file.name}`}
                  className="inline-flex items-center justify-center h-4 w-4 rounded text-muted hover:text-ink bg-transparent border-0 cursor-pointer"
                >
                  <CloseIcon size={11} />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <textarea
        ref={textareaRef}
        id="setup-chat-input"
        name="setupPrompt"
        rows={isZeroState ? 2 : 1}
        value={inputText}
        onChange={(e) => setInputText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
          }
        }}
        placeholder={
          isDragging
            ? 'Release to plug files into your workspace…'
            : isZeroState
              ? spec.composerPlaceholder
              : spec.followupPlaceholder
        }
        className={`w-full bg-transparent border-0 px-1 pb-2 text-[15px] text-ink placeholder:text-smoke resize-none focus:outline-none ${isZeroState ? "min-h-[4.25rem]" : "min-h-[44px]"}`}
      />

      <div className="flex items-center justify-between gap-3 pt-1">
        <label
          htmlFor="setup-file-input"
          className="btn-press inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-hairline bg-subtle text-muted hover:text-ink hover:border-edge text-xs font-medium cursor-pointer whitespace-nowrap"
        >
          <PaperclipIcon size={15} />
          <span>Attach files</span>
        </label>

        <button
          type="submit"
          disabled={!inputText.trim() && pendingFiles.length === 0}
          aria-label="Send setup details"
          className="btn-press inline-flex items-center justify-center h-9 w-9 rounded-full bg-accent text-accent-ink border-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
        >
          <ArrowUpIcon size={16} />
        </button>
      </div>
    </form>
  );

  return (
    <div className="app-shell relative bg-ground text-ink flex flex-col sm:p-2.5">
      <div className="relative flex-1 flex flex-col min-h-0 bg-surface sm:rounded-2xl sm:border sm:border-hairline overflow-hidden">
        {/* Minimal Astryx Entry Top Bar */}
        <header className="shrink-0 h-14 px-4 sm:px-6 border-b border-hairline flex items-center justify-between gap-4">
          <div className="flex items-center shrink-0">
            <span
              className="font-sans text-sm font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
              translate="no"
            >
              Plugdin
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {scenario && (
              <button
                type="button"
                onClick={switchUseCase}
                className="btn-press min-h-[36px] px-3 rounded-lg text-xs font-medium text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer whitespace-nowrap shrink-0"
              >
                Switch use case
              </button>
            )}
            <AccountChip />
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="btn-press inline-flex items-center justify-center h-9 w-9 rounded-lg text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer shrink-0"
            >
              {darkMode ? <SunIcon size={17} filled /> : <MoonIcon size={17} filled />}
            </button>
          </div>
        </header>

        {!scenario ? (
          <ScenarioPicker onChoose={setScenario} onTrySample={handleSkipDemo} />
        ) : isZeroState ? (
          <>
          <main className="chat-scroll relative px-4 sm:px-6 py-8 flex flex-col">
            <div className="max-w-[660px] w-full mx-auto space-y-7 my-auto">
              <div className="text-center space-y-3">
                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={shuffleAvatar}
                    title="Generate a new random pixel avatar"
                    aria-label="Generate a new random Plugdin pixel avatar"
                    className="group relative btn-press inline-flex items-center justify-center rounded-[10px] bg-transparent border-0 p-0 cursor-pointer"
                  >
                    <Avatar
                      name="Plugdin"
                      size="xl"
                      tone="assistant"
                      seed={draft.avatarSeed}
                      status="online"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center h-6 w-6 rounded-full bg-surface border border-hairline text-muted group-hover:text-ink group-hover:border-edge shadow-xs"
                    >
                      <ShuffleIcon size={12} />
                    </span>
                  </button>
                </div>
                <div className="space-y-1.5">
                  <h1 className="allo-display text-ink">{spec.headline}</h1>
                  <p className="text-sm text-muted max-w-[60ch] mx-auto leading-relaxed">
                    {spec.subhead}
                  </p>
                </div>
              </div>

              <div
                data-tour="starters"
                aria-label={spec.setupChipAria}
                className="grid grid-cols-2 gap-2 pt-1"
              >
                {spec.setupChips.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    title={item.title}
                    onClick={() => handleSend(item.prompt)}
                    className="btn-press starter-chip min-w-0 overflow-hidden text-left cursor-pointer flex items-center gap-1.5 min-h-11 px-3 rounded-full border border-hairline bg-subtle/70 hover:bg-subtle hover:border-edge sm:block sm:min-h-0 sm:px-4 sm:py-3 sm:rounded-2xl sm:space-y-0.5"
                  >
                    <BuildingIcon size={14} className="sm:hidden shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink leading-snug sm:hidden">
                      {item.chipLabel}
                    </span>
                    <span className="hidden sm:block text-sm font-medium text-ink leading-snug">
                      {item.title}
                    </span>
                    <span className="hidden sm:block text-xs text-smoke">{item.subtitle}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-smoke text-center leading-relaxed max-w-[60ch] mx-auto">
                Files are read and kept in this browser. Confidential ones never go to the cloud.
              </p>
            </div>
            <SiteFooter />
          </main>
          <div className="composer-dock px-4 sm:px-6 pt-2">
            <div className="max-w-[680px] mx-auto">{composerElement}</div>
          </div>
          </>
        ) : (
          <>
            <main className="chat-scroll relative px-4 sm:px-6 py-6">
              <div className="max-w-[680px] mx-auto space-y-6">
                {messages.map((msg, idx) => {
                  const isLastAssistant =
                    msg.role === 'assistant' && idx === messages.length - 1;

                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[84%] sm:max-w-[78%] space-y-1.5 text-right">
                          <div className="inline-block text-left rounded-[22px] rounded-br-md bg-subtle px-4 py-2.5 text-[15px] text-ink leading-relaxed break-words">
                            {msg.text}
                          </div>
                          {msg.attachedNames && msg.attachedNames.length > 0 && (
                            <p className="text-xs font-mono text-smoke pr-1">
                              Attached: {msg.attachedNames.join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-3">
                      <Avatar
                        name={draft.assistantName || 'Plugdin'}
                        size="sm"
                        tone="assistant"
                        seed={draft.avatarSeed}
                        status="online"
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0 space-y-4">
                        <p className="text-[15px] text-ink leading-[1.65]">{msg.text}</p>

                        {/* Live Editable Business Blueprint Card on the latest assistant reply */}
                        {isLastAssistant && msg.showBlueprint && (
                          <div className="rounded-2xl border border-hairline bg-subtle/60 p-4 sm:p-5 space-y-4">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  onClick={shuffleAvatar}
                                  title="Shuffle pixel assistant avatar"
                                  aria-label="Generate random pixel assistant avatar"
                                  className="group relative btn-press inline-flex items-center justify-center rounded-[9px] bg-transparent border-0 p-0 cursor-pointer shrink-0"
                                >
                                  <Avatar
                                    name={draft.assistantName || 'Ada'}
                                    size="lg"
                                    tone="assistant"
                                    seed={draft.avatarSeed}
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="absolute -bottom-0.5 -right-0.5 inline-flex items-center justify-center h-5 w-5 rounded-full bg-surface border border-hairline text-muted group-hover:text-ink"
                                  >
                                    <ShuffleIcon size={10} />
                                  </span>
                                </button>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-ink truncate">
                                    {draft.companyName || spec.defaultWorkspaceName}
                                  </p>
                                  <p className="text-xs text-muted truncate">
                                    Assistant:{' '}
                                    <strong className="font-medium text-ink">
                                      {draft.assistantName || 'Choose a name'}
                                    </strong>
                                    {' · '}
                                    {draft.location}
                                  </p>
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-mono text-device shrink-0">
                                <CheckIcon size={13} />
                                <span>Ready</span>
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label
                                  htmlFor="blueprint-company"
                                  className="block text-xs font-medium text-muted"
                                >
                                  {spec.workspaceFieldLabel}
                                </label>
                                <input
                                  id="blueprint-company"
                                  type="text"
                                  value={draft.companyName}
                                  onChange={(e) =>
                                    setDraft((d) => ({
                                      ...d,
                                      companyName: e.target.value,
                                      useSampleData: e.target.value
                                        .toLowerCase()
                                        .includes('okafor'),
                                    }))
                                  }
                                  placeholder={spec.workspaceFieldPlaceholder}
                                  className="inset-well w-full min-h-[38px] px-3 text-sm bg-surface"
                                />
                              </div>

                              <div className="space-y-1">
                                <label
                                  htmlFor="blueprint-agent"
                                  className="block text-xs font-medium text-muted"
                                >
                                  {spec.assistantFieldLabel}
                                </label>
                                <input
                                  id="blueprint-agent"
                                  type="text"
                                  value={draft.assistantName}
                                  onChange={(e) =>
                                    setDraft((d) => ({ ...d, assistantName: e.target.value }))
                                  }
                                  placeholder="e.g. Tola, Zara, Ada"
                                  className="inset-well w-full min-h-[38px] px-3 text-sm bg-surface"
                                />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <span className="block text-xs font-medium text-muted">
                                Default privacy rule
                              </span>
                              <div
                                role="radiogroup"
                                aria-label="Default privacy rule"
                                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface border border-hairline"
                              >
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={draft.policyMode === 'device_first'}
                                  onClick={() =>
                                    setDraft((d) => ({ ...d, policyMode: 'device_first' }))
                                  }
                                  className={`btn-press min-h-[34px] px-2.5 rounded-lg text-xs cursor-pointer whitespace-nowrap ${
                                    draft.policyMode === 'device_first'
                                      ? 'bg-accent text-accent-ink font-semibold'
                                      : 'bg-transparent text-muted hover:text-ink font-medium'
                                  }`}
                                >
                                  Smart balance
                                </button>
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={draft.policyMode === 'device_only'}
                                  onClick={() =>
                                    setDraft((d) => ({ ...d, policyMode: 'device_only' }))
                                  }
                                  className={`btn-press inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 rounded-lg text-xs cursor-pointer whitespace-nowrap ${
                                    draft.policyMode === 'device_only'
                                      ? 'bg-accent text-accent-ink font-semibold'
                                      : 'bg-transparent text-muted hover:text-ink font-medium'
                                  }`}
                                >
                                  <LockIcon size={12} filled={draft.policyMode === 'device_only'} />
                                  <span>Strict device only</span>
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-3 pt-2 border-t border-hairline flex-wrap">
                              <p className="text-xs text-muted tabular-nums">
                                {draft.uploadedDocs.length > 0
                                  ? `${draft.uploadedDocs.length} custom ${
                                      draft.uploadedDocs.length === 1 ? 'file' : 'files'
                                    } plugged in`
                                  : draft.useSampleData
                                    ? 'Includes 6 sample Okafor Freight files'
                                    : 'Starter files ready — drop yours anytime'}
                              </p>

                              <button
                                type="button"
                                onClick={handleLaunch}
                                disabled={
                                  !draft.assistantName.trim() ||
                                  (spec.launchNeedWorkspaceName && !draft.companyName.trim())
                                }
                                className="btn-primary text-xs min-h-[38px]"
                              >
                                <span>
                                  Launch {draft.companyName.trim() || 'workspace'}
                                </span>
                                <ArrowRightIcon size={14} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={scrollEndRef} />
              </div>
            </main>

            <div className="composer-dock px-4 sm:px-6 pt-2">
              <div className="max-w-[680px] mx-auto">{composerElement}</div>
            </div>
          </>
        )}
      </div>

      <Toast />
    </div>
  );
}
