import { useCallback, useEffect, useRef, useState } from 'react';
import { addFiles } from '../services/knowledge/addFiles';
import { useAi } from '../services/ai/AiProvider';
import { CloudConsentError, JobBlockedError } from '../services/ai/errors';
import type { RouteDecision } from '../services/ai/types';
import { applyStepEdits, looksLikeAction, planActions } from '../services/actions/plan';
import { guessTimeZone } from '../services/actions/dates';
import { executeStep } from '../services/actions/execute';
import type { ActionPlan } from '../services/actions/types';
import { useGoogleSession } from '../services/google/GoogleSession';
import { SCENARIOS } from '../scenarios';
import { useActionLog } from '../state/actionLog';
import { useAppStore } from '../state/AppStore';
import type { ChatMessageItem } from '../types';
import { ActionConfirmCard } from './ActionConfirmCard';
import { ActionResultCard } from './ActionResultCard';
import { Avatar } from './Avatar';
import { DeviceAndOfflineBanners, RouteInterruptCards } from './ChatBanners';
import { ChatMessage } from './ChatMessage';
import { Composer } from './Composer';
import { ConnectGoogleButton } from './ConnectGoogleButton';
import { MessageIcon, ShuffleIcon, SidebarIcon } from './Icons';
import { SiteFooter } from './SiteFooter';
import { WhyHereDrawer } from './WhyHereDrawer';

interface PendingCloudJob {
  question: string;
  privateMode: boolean;
  mentionedDocIds: string[];
  decision: RouteDecision;
}

interface ChatWorkspaceProps {
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  queuedMentionDocId?: string | null;
  onConsumeQueuedMention?: () => void;
  onOpenPanel?: (tab: 'files' | 'rules' | 'mcp' | 'team' | 'actions', anchor?: string) => void;
}


function summarizeThreadTitle(question: string): string {
  const clean = question.replace(/\s+/g, ' ').trim();
  if (clean.length <= 42) return clean;
  return `${clean.slice(0, 40).trimEnd()}…`;
}

export function ChatWorkspace({
  inspectorOpen,
  onToggleInspector,
  queuedMentionDocId,
  onConsumeQueuedMention,
  onOpenPanel,
}: ChatWorkspaceProps) {
  const ai = useAi();
  const {
    assistant,
    randomizeAssistantAvatar,
    policy,
    documents,
    scenario,
    team,
    deviceStatus,
    refreshDeviceStatus,
    isOffline,
    addActivity,
    activeThread,
    activeThreadId,
    updateThreadMessages,
    setThreadOrigin,
    clearThread,
    setDocuments,
    showToast,
  } = useAppStore();
  const google = useGoogleSession();
  const actionLog = useActionLog();

  const messages = activeThread?.messages ?? [];
  const ownerName = team[0]?.name ?? 'Owner';

  const [draft, setDraft] = useState('');
  const [mentionedDocIds, setMentionedDocIds] = useState<string[]>([]);
  const [privateMode, setPrivateMode] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingConsent, setPendingConsent] = useState<PendingCloudJob | null>(null);
  const [blockedJob, setBlockedJob] = useState<PendingCloudJob | null>(null);
  const [errorJob, setErrorJob] = useState<{
    question: string;
    mentionedDocIds: string[];
    message: string;
  } | null>(null);
  const [downloadingPct, setDownloadingPct] = useState<number | null>(null);
  const [inspectedMessage, setInspectedMessage] = useState<ChatMessageItem | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  // Consume 1-click "@ Mention in chat" requests coming from FilesPanel
  useEffect(() => {
    if (!queuedMentionDocId) return;
    setMentionedDocIds((prev) =>
      prev.includes(queuedMentionDocId) ? prev : [...prev, queuedMentionDocId]
    );
    onConsumeQueuedMention?.();
  }, [queuedMentionDocId, onConsumeQueuedMention]);

  const handleUploadFiles = useCallback(
    async (files: File[]) => {
      const used = documents.reduce((sum, d) => sum + d.sizeBytes, 0);
      const added = await addFiles(files, used);
      setDocuments((prev) => [...added, ...prev]);
      const ok = added.filter((d) => d.status === 'indexed');
      const failed = added.length - ok.length;
      if (ok.length > 0) {
        setMentionedDocIds((prev) => [...new Set([...prev, ...ok.map((d) => d.id)])]);
      }
      showToast({
        message:
          failed === 0
            ? ok.length === 1
              ? `Read ${ok[0].name} on this device.`
              : `Read ${ok.length} files on this device.`
            : ok.length === 0
              ? `Could not read ${failed === 1 ? added[0].name : `${failed} files`}. See the note on the file.`
              : `Read ${ok.length} file${ok.length === 1 ? '' : 's'}. ${failed} could not be read.`,
      });
      return added;
    },
    [documents, setDocuments, showToast]
  );

  // Reset transient banners & abort any in-flight stream when switching threads
  useEffect(() => {
    abortRef.current?.abort();
    setPendingConsent(null);
    setBlockedJob(null);
    setErrorJob(null);
    setIsStreaming(false);
  }, [activeThreadId]);

  const isZeroState =
    messages.length === 0 && !pendingConsent && !blockedJob && !errorJob;

  useEffect(() => {
    if (!isZeroState) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, pendingConsent, blockedJob, errorJob, isZeroState]);

  const policySummary =
    policy.mode === 'device_only'
      ? 'Device only'
      : policy.mode === 'always_cloud'
        ? 'Always cloud (non-Confidential)'
        : `Cloud above ${policy.cloudAbovePages}\u00A0pages or ${policy.cloudAboveDocs}\u00A0docs`;

  const spec = SCENARIOS[assistant.scenario === 'personal' || scenario === 'personal' ? 'personal' : 'business'];

  const readable = documents.filter((d) => d.status === 'indexed');
  const docStarters = [
    readable[0] && {
      label: `Summarise ${readable[0].name}`,
      route: `${readable[0].type} · ${readable[0].pages} page${readable[0].pages === 1 ? '' : 's'}`,
      question: `Summarise the key points from ${readable[0].name}`,
    },
    (readable[1] ?? readable[0]) &&
      (readable[1] ?? readable[0]).keywords[0] && {
        label: `What does ${(readable[1] ?? readable[0]).name} say about ${(readable[1] ?? readable[0]).keywords[0]}?`,
        route: `${(readable[1] ?? readable[0]).type} · local search`,
        question: `What does ${(readable[1] ?? readable[0]).name} say about ${(readable[1] ?? readable[0]).keywords[0]}?`,
      },
    readable.length > 1 && {
      label: `Compare ${readable[0].name} and ${readable[1].name}`,
      route: `${readable.length > 2 ? 'Cloud likely' : 'Two files'} · asks first`,
      question: `Compare ${readable[0].name} and ${readable[1].name}`,
    },
  ].filter((x): x is { label: string; route: string; question: string } => Boolean(x));

  const starterPrompts =
    readable.length > 0 && docStarters[0]
      ? [...spec.workspaceStarters.slice(0, 3), docStarters[0]]
      : spec.workspaceStarters;

  const executeAsk = useCallback(
    async (
      question: string,
      usePrivate: boolean,
      docIds: string[],
      allowCloudOnce = false,
      userAlreadyPosted = false
    ) => {
      const targetThreadId = activeThreadId;
      if (!targetThreadId) return;

      setPendingConsent(null);
      setBlockedJob(null);
      setErrorJob(null);

      const userId = `u-${Date.now()}`;
      const botId = `a-${Date.now() + 1}`;
      const nowIso = new Date().toISOString();
      const historySnapshot = messages
        .filter((m) => !m.streaming)
        .map((m) => ({ role: m.role, text: m.text }));
      const mentionedDocs = docIds
        .map((id) => documents.find((d) => d.id === id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d))
        .map((d) => ({ id: d.id, name: d.name, sensitivity: d.sensitivity }));

      const nextTitle =
        activeThread && activeThread.messages.length === 0
          ? summarizeThreadTitle(
              question || (mentionedDocs[0] ? `About ${mentionedDocs[0].name}` : 'New chat')
            )
          : undefined;

      updateThreadMessages(
        targetThreadId,
        (prev) => [
          ...prev,
          ...(!userAlreadyPosted
            ? [
                {
                  id: userId,
                  role: 'user' as const,
                  text: question,
                  timestamp: nowIso,
                  privateMode: usePrivate,
                  mentionedDocs: mentionedDocs.length > 0 ? mentionedDocs : undefined,
                },
              ]
            : []),
          {
            id: botId,
            role: 'assistant',
            text: '',
            timestamp: nowIso,
            streaming: true,
            questionText: question,
          },
        ],
        userAlreadyPosted ? undefined : nextTitle
      );
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        if (looksLikeAction(question)) {
          const plan = await planActions({
            question,
            documents,
            mentionedDocIds: docIds,
            team,
            now: new Date(),
            timeZone: guessTimeZone(),
          });
          if (controller.signal.aborted) throw new DOMException('Request cancelled.', 'AbortError');
          if (plan) {
            updateThreadMessages(targetThreadId, (prev) =>
              prev.map((m) =>
                m.id === botId
                  ? {
                      ...m,
                      text: plan.summary,
                      actionPlan: plan,
                      streaming: false,
                    }
                  : m
              )
            );
            return;
          }
        }

        const result = await ai.ask(
          {
            question,
            privateMode: usePrivate,
            history: historySnapshot,
            mentionedDocIds: docIds.length > 0 ? docIds : undefined,
          },
          policy,
          {
            allowCloudOnce,
            signal: controller.signal,
            onToken: (token) => {
              updateThreadMessages(targetThreadId, (prev) =>
                prev.map((m) => (m.id === botId ? { ...m, text: m.text + token } : m))
              );
            },
          }
        );

        setThreadOrigin(targetThreadId, result.decision.origin);
        updateThreadMessages(targetThreadId, (prev) =>
          prev.map((m) =>
            m.id === botId
              ? {
                  ...m,
                  text: result.answer,
                  decision: result.decision,
                  sources: result.sources,
                  durationMs: result.durationMs,
                  policySnapshot: { ...policy },
                  streaming: false,
                }
              : m
          )
        );

        addActivity({
          actor: ownerName,
          timestamp: new Date().toISOString(),
          origin: result.decision.origin,
          documentsUsed: Array.from(new Set(result.sources.map((s) => s.docName))),
          questionPreview: usePrivate ? null : question,
          privateMode: usePrivate,
        });
      } catch (err) {
        if (err instanceof CloudConsentError) {
          updateThreadMessages(targetThreadId, (prev) => prev.filter((m) => m.id !== botId));
          setPendingConsent({ question, privateMode: usePrivate, mentionedDocIds: docIds, decision: err.decision });
        } else if (err instanceof JobBlockedError) {
          updateThreadMessages(targetThreadId, (prev) => prev.filter((m) => m.id !== botId));
          setBlockedJob({ question, privateMode: usePrivate, mentionedDocIds: docIds, decision: err.decision });
        } else if (err instanceof DOMException && err.name === 'AbortError') {
          updateThreadMessages(targetThreadId, (prev) =>
            prev.map((m) =>
              m.id === botId ? { ...m, text: m.text || 'Reply stopped.', streaming: false } : m
            )
          );
        } else {
          updateThreadMessages(targetThreadId, (prev) => prev.filter((m) => m.id !== botId));
          setErrorJob({
            question,
            mentionedDocIds: docIds,
            message:
              err instanceof Error
                ? err.message
                : 'Something interrupted the reply. Try sending your question again.',
          });
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [
      ai,
      policy,
      messages,
      documents,
      activeThread,
      activeThreadId,
      updateThreadMessages,
      setThreadOrigin,
      addActivity,
      ownerName,
      team,
    ]
  );

  const submitQuestion = useCallback(
    async (rawQuestion: string, overrideDocIds?: string[]) => {
      const docIds = overrideDocIds ?? mentionedDocIds;
      const trimmed = rawQuestion.trim();
      const question =
        trimmed ||
        (docIds.length === 1
          ? 'Summarise the key details in this file.'
          : docIds.length > 1
            ? 'Compare the key details across these mentioned files.'
            : '');
      if (!question || isStreaming) return;

      setDraft('');
      setMentionedDocIds([]);
      setPendingConsent(null);
      setBlockedJob(null);
      setErrorJob(null);

      // Start the reply immediately (typing indicator, no pre-route wait). Consent and blocks
      // are handled inside executeAsk after a single plan.
      await executeAsk(question, privateMode, docIds, false);
    },
    [isStreaming, privateMode, mentionedDocIds, executeAsk]
  );

  const patchPlan = useCallback(
    (threadId: string, messageId: string, updater: (plan: ActionPlan) => ActionPlan) => {
      updateThreadMessages(threadId, (prev) =>
        prev.map((m) => (m.id === messageId && m.actionPlan ? { ...m, actionPlan: updater(m.actionPlan) } : m))
      );
    },
    [updateThreadMessages]
  );

  const handleApproveStep = useCallback(
    async (messageId: string, stepId: string, edits: Record<string, string>, includeRedacted: boolean) => {
      const threadId = activeThreadId;
      if (!threadId) return;
      const message = (activeThread?.messages ?? messages).find((m) => m.id === messageId);
      const plan = message?.actionPlan;
      const raw = plan?.steps.find((s) => s.id === stepId);
      if (!plan || !raw || raw.status === 'done' || raw.status === 'cancelled') return;
      const step = { ...applyStepEdits(raw, edits), includeRedacted, status: 'running' as const };
      patchPlan(threadId, messageId, (current) => ({
        ...current,
        steps: current.steps.map((s) => (s.id === stepId ? step : s)),
      }));
      const dryRun = !google.accessToken;
      const actionResult = await executeStep(step, {
        accessToken: google.accessToken,
        dryRun,
        documents,
      });
      patchPlan(threadId, messageId, (current) => ({
        ...current,
        steps: current.steps.map((s) =>
          s.id === stepId ? { ...s, status: actionResult.ok ? 'done' : 'error', includeRedacted } : s
        ),
        results: [...current.results.filter((r) => r.stepId !== stepId), actionResult],
      }));
      actionLog.append({
        question: plan.question,
        result: actionResult,
        dryRun: actionResult.dryRun,
      });
    },
    [activeThread, activeThreadId, messages, patchPlan, google.accessToken, documents, actionLog]
  );

  const handleCancelStep = useCallback(
    (messageId: string, stepId: string) => {
      const threadId = activeThreadId;
      if (!threadId) return;
      patchPlan(threadId, messageId, (current) => ({
        ...current,
        steps: current.steps.map((s) => (s.id === stepId && s.status === 'pending' ? { ...s, status: 'cancelled' } : s)),
      }));
    },
    [activeThreadId, patchPlan]
  );

  const [runningStepId, setRunningStepId] = useState<string | null>(null);

  const handlePrepareDevice = async () => {
    setDownloadingPct(deviceStatus.progress ?? 42);
    await ai.prepareDevice((pct) => setDownloadingPct(pct));
    setDownloadingPct(null);
    await refreshDeviceStatus();
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0">
      {/* Astryx Chat Header Bar */}
      <div className="shrink-0 h-12 px-4 sm:px-5 border-b border-hairline flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink truncate min-w-0">
          {activeThread?.title || 'New chat'}
        </p>

        <div className="flex items-center gap-2 shrink-0">
          <ConnectGoogleButton compact />
          {!isZeroState && (
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                if (activeThreadId) clearThread(activeThreadId);
                setPendingConsent(null);
                setBlockedJob(null);
                setErrorJob(null);
              }}
              className="btn-press text-xs font-medium link-inline bg-transparent border-0 cursor-pointer px-2 py-1 whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onToggleInspector}
            aria-label={inspectorOpen ? 'Hide workspace panel' : 'Show workspace panel'}
            aria-pressed={inspectorOpen}
            className="hidden xl:inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer whitespace-nowrap"
          >
            <SidebarIcon size={16} filled={inspectorOpen} />
            <span>{inspectorOpen ? 'Hide panel' : 'Workspace'}</span>
          </button>
        </div>
      </div>

      {/* Zero-State: Astryx AI Chat Landing Template */}
      {isZeroState ? (
        <>
        <div className="chat-scroll relative px-4 sm:px-6 py-8 flex flex-col">
          <div className="max-w-[660px] w-full mx-auto space-y-7 my-auto">
            <DeviceAndOfflineBanners
              deviceStatus={deviceStatus}
              downloadingPct={downloadingPct}
              isOffline={isOffline}
              onPrepareDevice={() => void handlePrepareDevice()}
            />

            <div className="text-center space-y-3">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={randomizeAssistantAvatar}
                  title={`Shuffle a new pixel avatar for ${assistant.name}`}
                  aria-label={`Generate new random pixel avatar for ${assistant.name}`}
                  className="group relative btn-press inline-flex items-center justify-center rounded-[10px] bg-transparent border-0 p-0 cursor-pointer"
                >
                  <Avatar
                    name={assistant.name}
                    size="xl"
                    tone="assistant"
                    seed={assistant.avatarSeed}
                    status={isOffline ? 'offline' : 'online'}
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
                <h1 className="astryx-display text-ink">
                  {spec.emptyTitle(assistant.name)}
                </h1>
                <p className="text-sm text-muted max-w-[60ch] mx-auto leading-relaxed">
                  {spec.emptyBody(assistant.name, assistant.companyName, policySummary)}
                </p>
              </div>
            </div>

            {/* Suggestion Buttons — composer is docked below this scroll area */}
            <div
              data-tour="starters"
              aria-label="Suggested questions"
              className="grid grid-cols-2 gap-2 pt-1"
            >
              {starterPrompts.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  title={item.label}
                  onClick={() => void submitQuestion(item.question, [])}
                  className="btn-press starter-chip min-w-0 overflow-hidden text-left cursor-pointer flex items-center gap-1.5 min-h-11 px-3 rounded-full border border-hairline bg-subtle/70 hover:bg-subtle hover:border-edge sm:block sm:min-h-0 sm:px-4 sm:py-3 sm:rounded-2xl sm:space-y-0.5"
                >
                  <MessageIcon size={14} className="sm:hidden shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink leading-snug sm:block sm:overflow-visible sm:whitespace-normal sm:text-clip">
                    {item.label}
                  </span>
                  <span className="hidden sm:block text-xs font-mono text-smoke">{item.route}</span>
                </button>
              ))}
            </div>
          </div>
          <SiteFooter />
        </div>
          <div className="composer-dock px-4 sm:px-6 pt-2">
            <div className="max-w-[680px] mx-auto" data-tour="ask">
              <Composer
                assistantName={assistant.name}
                companyName={assistant.companyName}
                askLabel={spec.askLabel(assistant.name)}
                placeholder={spec.composerPlaceholderChat(assistant.name)}
                value={draft}
                onChange={setDraft}
                documents={documents}
                mentionedDocIds={mentionedDocIds}
                onMentionedDocIdsChange={setMentionedDocIds}
                privateMode={privateMode}
                onPrivateModeChange={setPrivateMode}
                onSubmit={() => void submitQuestion(draft)}
                isBusy={isStreaming}
                onCancel={() => abortRef.current?.abort()}
                onUploadFiles={handleUploadFiles}
              />
            </div>
          </div>
        </>
      ) : (
        /* Active State: Astryx AI Chat Conversation Template */
        <>
          <div className="chat-scroll relative px-4 sm:px-6 py-6">
            <div className="max-w-[680px] mx-auto space-y-6">
              <DeviceAndOfflineBanners
                deviceStatus={deviceStatus}
                downloadingPct={downloadingPct}
                isOffline={isOffline}
                onPrepareDevice={() => void handlePrepareDevice()}
              />

              <div className="space-y-6">
                {messages.map((msg) => (
                  <div key={msg.id} className="space-y-3">
                    <ChatMessage
                      message={msg}
                      assistantName={assistant.name}
                      assistantAvatarSeed={assistant.avatarSeed}
                      userName={ownerName}
                      isOffline={isOffline}
                      onInspectWhy={(m) => setInspectedMessage(m)}
                    />
                    {msg.actionPlan && (
                      <div className="space-y-2 sm:pl-10">
                        {msg.actionPlan.steps.map((step) => {
                          const stepResult = msg.actionPlan?.results.find((r) => r.stepId === step.id);
                          return (
                            <div key={step.id} className="space-y-2">
                              <ActionConfirmCard
                                step={step}
                                result={stepResult}
                                dryRun={!google.accessToken}
                                busy={runningStepId === step.id}
                                onApprove={(edits, includeRedacted) => {
                                  setRunningStepId(step.id);
                                  void handleApproveStep(msg.id, step.id, edits, includeRedacted).finally(() =>
                                    setRunningStepId(null)
                                  );
                                }}
                                onCancel={() => handleCancelStep(msg.id, step.id)}
                              />
                              {stepResult && <ActionResultCard step={step} result={stepResult} />}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <RouteInterruptCards
                pendingConsent={pendingConsent}
                blockedJob={blockedJob}
                errorJob={errorJob}
                isOffline={isOffline}
                onConfirmCloud={() =>
                  pendingConsent &&
                  void executeAsk(
                    pendingConsent.question,
                    pendingConsent.privateMode,
                    pendingConsent.mentionedDocIds,
                    true,
                    true
                  )
                }
                onCancelCloud={() => setPendingConsent(null)}
                onNarrowQuestion={() => {
                  if (blockedJob) {
                    setDraft(blockedJob.question);
                    setMentionedDocIds(blockedJob.mentionedDocIds);
                  }
                  setBlockedJob(null);
                }}
                onAllowCloudOnce={() =>
                  blockedJob &&
                  void executeAsk(
                    blockedJob.question,
                    false,
                    blockedJob.mentionedDocIds,
                    true
                  )
                }
                onRetryError={() =>
                  errorJob &&
                  void executeAsk(errorJob.question, privateMode, errorJob.mentionedDocIds, false, true)
                }
              />

              <div ref={scrollEndRef} />
            </div>
          </div>

          <div className="composer-dock px-4 sm:px-6 pt-2">
            <div className="max-w-[680px] mx-auto">
              <Composer
                assistantName={assistant.name}
                companyName={assistant.companyName}
                askLabel={spec.askLabel(assistant.name)}
                placeholder={spec.composerPlaceholderChat(assistant.name)}
                value={draft}
                onChange={setDraft}
                documents={documents}
                mentionedDocIds={mentionedDocIds}
                onMentionedDocIdsChange={setMentionedDocIds}
                privateMode={privateMode}
                onPrivateModeChange={setPrivateMode}
                onSubmit={() => void submitQuestion(draft)}
                isBusy={isStreaming}
                onCancel={() => abortRef.current?.abort()}
                onUploadFiles={handleUploadFiles}
              />
            </div>
          </div>
        </>
      )}

      <WhyHereDrawer
        open={inspectedMessage !== null}
        onClose={() => setInspectedMessage(null)}
        question={inspectedMessage?.questionText ?? ''}
        decision={inspectedMessage?.decision ?? null}
        sources={inspectedMessage?.sources ?? []}
        policy={inspectedMessage?.policySnapshot ?? policy}
        durationMs={inspectedMessage?.durationMs}
      />
    </div>
  );
}
