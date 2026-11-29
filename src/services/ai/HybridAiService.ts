import { getLiveAssistant, getLiveOffline, getLivePolicy } from '../../mock/assistantStore';
import { getLiveDocuments } from '../../mock/documentsStore';
import type { KnowledgeDocument } from '../../types';
import { knowledgeBase } from '../knowledge/knowledgeBase';
import { retrievePassages } from '../knowledge/retrieve';
import { estimateTokens } from '../knowledge/text';
import type { Passage } from '../knowledge/types';
import type { ModelBackend } from './backend';
import { CloudConsentError, JobBlockedError } from './errors';
import { buildAskPrompt, extractCitations, tonePrompt } from './prompts';
import { buildSmallTalkPrompt, detectSmallTalk, isPureGreeting, smallTalkReply } from './smallTalk';
import {
  DEVICE_PASSAGES,
  decideRoute,
  isHeavyQuestion,
  type TouchedDoc,
  WIDE_PASSAGES,
} from './router';
import type {
  AiService,
  AskRequest,
  AskResult,
  DeviceStatus,
  EngineMode,
  Origin,
  Policy,
  RouteDecision,
  Source,
} from './types';

interface Plan {
  decision: RouteDecision;
  context: Passage[];
  noMatch: boolean;
  touchesConfidential: boolean;
  smallTalk?: import('./smallTalk').SmallTalkKind;
}

const MAX_CHUNKS_PER_DOC = 40;
const MAX_CONTEXT_CHUNKS = 120;

function asTouched(d: KnowledgeDocument): TouchedDoc {
  const tokens = knowledgeBase.chunksOf(d.id).reduce((s, c) => s + estimateTokens(c.text), 0);
  return { id: d.id, name: d.name, sensitivity: d.sensitivity, pages: d.pages, tokens };
}

/**
 * Retrieval + routing + prompting. The model itself is a swappable backend (Firebase AI Logic in
 * production). This class never imports an AI SDK.
 */
export class HybridAiService implements AiService {
  readonly mode: EngineMode;
  readonly engineLabel: string;
  private deviceStatus: DeviceStatus = 'unavailable';

  constructor(private readonly backend: ModelBackend, mode: 'live' | 'extractive') {
    this.mode = mode;
    this.engineLabel = backend.label;
  }

  async warmup(): Promise<void> {
    await knowledgeBase.load();
    await Promise.all([this.backend.warmup(), this.backend.device().then((info) => {
      this.deviceStatus = info.status;
    })]);
  }

  async getDeviceStatus() {
    await knowledgeBase.load();
    const info = await this.backend.device();
    this.deviceStatus = info.status;
    return info;
  }

  prepareDevice(onProgress: (pct: number) => void): Promise<void> {
    return this.backend.prepareDevice(onProgress);
  }

  private async plan(req: AskRequest, policy: Policy): Promise<Plan> {
    const smallTalk = detectSmallTalk(req.question);
    if (smallTalk) {
      const empty = {
        estTokens: Math.ceil(req.question.length / 4),
        docsTouched: 0,
        pagesTouched: 0,
        origin: 'on_device' as const,
        reason: 'Short greeting or small talk — no file search.',
      };
      return { decision: empty, context: [], noMatch: false, touchesConfidential: false, smallTalk };
    }

    await knowledgeBase.load();
    if (this.mode === 'live') this.deviceStatus = (await this.backend.device()).status;
    else this.deviceStatus = 'ready';

    const docs = getLiveDocuments().filter((d) => d.status === 'indexed' && knowledgeBase.hasText(d.id));
    const byId = new Map(docs.map((d) => [d.id, d]));
    const mentioned = (req.mentionedDocIds ?? []).filter((id) => byId.has(id));
    const scope = new Set(mentioned.length ? mentioned : docs.map((d) => d.id));
    const scopeHasConfidential = docs.some((d) => scope.has(d.id) && d.sensitivity === 'confidential');
    // Never send Confidential file text to a cloud embeddings API. The Firebase AI Logic
    // web SDK does not currently expose embeddings, so this falls back to local BM25.
    const allowCloudEmbeddings = !scopeHasConfidential && !req.privateMode && policy.mode !== 'device_only';

    // Drop weak matches: a stray word in a Confidential file must not pull it into an unrelated question.
    let narrow = keepRelevant(await retrievePassages(req.question, DEVICE_PASSAGES, scope, { allowCloudEmbeddings }), 0.3);
    let wide = keepRelevant(await retrievePassages(req.question, WIDE_PASSAGES, scope, { allowCloudEmbeddings }), 0.4);
    if (mentioned.length > 0 && narrow.length < 2) {
      // "Summarise this file" has no search terms: fall back to the start of each mentioned file.
      const lead = (n: number) =>
        mentioned.flatMap((id) => knowledgeBase.chunksOf(id).slice(0, n)).map((c) => ({ ...c, score: 0 }));
      narrow = lead(Math.max(1, Math.floor(DEVICE_PASSAGES / mentioned.length)));
      wide = lead(WIDE_PASSAGES);
    }
    const noMatch = narrow.length === 0;

    const docIdsOf = (ps: Passage[]) => [...new Set([...ps.map((p) => p.docId), ...mentioned])];
    const touched = (ids: string[]) => ids.map((id) => byId.get(id)).filter((d): d is KnowledgeDocument => !!d).map(asTouched);
    const narrowDocs = touched(docIdsOf(narrow));
    const wideDocs = touched(docIdsOf(wide));

    const history = req.history.slice(-4);
    const historyChars = history.reduce((s, h) => s + Math.min(300, h.text.length), 0);

    const decision = decideRoute({
      question: req.question,
      historyChars,
      narrowTokens: narrow.reduce((s, p) => s + estimateTokens(p.text), 0),
      narrowPages: new Set(narrow.map((p) => `${p.docId}|${p.locator}`)).size,
      narrowDocs,
      wideDocs,
      explicitMentions: mentioned.length,
      noMatch,
      policy,
      privateMode: req.privateMode,
      deviceStatus: this.deviceStatus,
    });

    const heavy = isHeavyQuestion(req.question, mentioned.length);
    let context: Passage[];
    if (heavy) {
      // Cross-document job: send each touched document's text, in reading order, up to a cap.
      context = wideDocs
        .flatMap((d) => knowledgeBase.chunksOf(d.id).slice(0, MAX_CHUNKS_PER_DOC))
        .slice(0, MAX_CONTEXT_CHUNKS)
        .map((c) => ({ ...c, score: 0 }));
    } else {
      context = narrow;
    }
    const touchedDocs = heavy ? wideDocs : narrowDocs;
    return {
      decision,
      context,
      noMatch,
      touchesConfidential: touchedDocs.some((d) => d.sensitivity === 'confidential'),
    };
  }

  async planRoute(req: AskRequest, policy: Policy): Promise<RouteDecision> {
    return (await this.plan(req, policy)).decision;
  }

  async ask(
    req: AskRequest,
    policy: Policy,
    opts: { onToken: (t: string) => void; allowCloudOnce?: boolean; signal?: AbortSignal }
  ): Promise<AskResult> {
    const started = performance.now();
    let ttftMs = 0;
    const markFirst = (() => {
      let once = false;
      return () => {
        if (!once) {
          once = true;
          ttftMs = Math.round(performance.now() - started);
        }
      };
    })();
    const onToken = (t: string) => {
      if (t) markFirst();
      opts.onToken(t);
    };

    const plan = await this.plan(req, policy);
    const { decision } = plan;
    const assistant = getLiveAssistant();

    if (decision.blocked) throw new JobBlockedError(decision);
    if (decision.origin === 'cloud') {
      if (getLiveOffline()) throw new Error('You are offline, so cloud jobs are unavailable. Narrow the question or reconnect.');
      if (decision.needsConsent && !opts.allowCloudOnce) throw new CloudConsentError(decision);
    }

    if (plan.smallTalk) {
      const kind = plan.smallTalk;
      if (isPureGreeting(kind) || kind === 'how_are_you' || kind === 'capabilities') {
        const text = smallTalkReply(kind, assistant);
        onToken(text);
        return {
          decision: { ...decision, needsConsent: false },
          answer: text,
          sources: [],
          durationMs: Math.round(performance.now() - started),
          ttftMs,
        };
      }
      // Longer small talk (reserved): lean Firebase AI Logic call, no passages.
      const prompt = buildSmallTalkPrompt(assistant, req.question, req.history);
      const cloudFallbackAllowed =
        policy.mode !== 'device_only' && !req.privateMode && !policy.askBeforeCloud && !getLiveOffline();
      const gen = await this.backend.generate(prompt, {
        origin: 'on_device',
        cloudFallbackAllowed,
        onToken,
        signal: opts.signal,
      });
      return {
        decision: { ...decision, origin: gen.origin, needsConsent: false },
        answer: gen.text.trim(),
        sources: [],
        durationMs: Math.round(performance.now() - started),
        ttftMs,
      };
    }

    if (plan.noMatch) {
      const text = assistant.unknownReply;
      onToken(text);
      return { decision: { ...decision, needsConsent: false }, answer: text, sources: [], durationMs: Math.round(performance.now() - started), ttftMs };
    }

    const prompt = buildAskPrompt(assistant, req.question, plan.context, req.history);
    const cloudFallbackAllowed =
      decision.origin === 'on_device' &&
      policy.mode !== 'device_only' &&
      !req.privateMode &&
      !policy.askBeforeCloud &&
      !plan.touchesConfidential &&
      !getLiveOffline();

    const gen = await this.backend.generate(prompt, {
      origin: decision.origin,
      cloudFallbackAllowed,
      onToken,
      signal: opts.signal,
    });

    const { text, cited } = extractCitations(gen.text, plan.context);
    const used = cited.length ? cited : plan.context.slice(0, 2);
    const sources: Source[] = dedupe(used).map((p) => ({
      docId: p.docId,
      docName: p.docName,
      locator: p.locator,
      excerpt: p.text.replace(/\s+/g, ' ').slice(0, 200),
    }));

    // Report where it really ran, as the SDK said, not where we planned.
    const actual: Origin = gen.origin;
    const finalDecision: RouteDecision =
      actual === decision.origin
        ? { ...decision, needsConsent: false }
        : {
            ...decision,
            origin: actual,
            needsConsent: false,
            reason:
              actual === 'cloud'
                ? 'The device model was not available for this request, so the SDK used the cloud.'
                : 'The SDK answered on this device.',
          };
    return { decision: finalDecision, answer: text, sources, durationMs: Math.round(performance.now() - started), ttftMs };
  }

  async draftToneSample(tone: 'plain' | 'formal' | 'warm', rules: string[]): Promise<string> {
    if (this.mode === 'extractive') {
      return 'Lagos to Abuja costs ₦680 per kg under 500 kg and ₦540 per kg from 500 kg. Minimum fee is ₦45,000 (Lagos_Abuja_Rate_Card_2026.xlsx, row 12).';
    }
    const out = await this.backend.generate(tonePrompt(tone, rules), {
      origin: 'on_device',
      cloudFallbackAllowed: true,
      onToken: () => {},
    });
    return out.text.trim();
  }

  async runTool(
    toolName: string,
    args: unknown,
    meta?: { handlerType: 'knowledge' | 'webhook'; webhookUrl?: string }
  ): Promise<{ origin: Origin; output: unknown; durationMs: number }> {
    const started = performance.now();
    if (meta?.handlerType === 'webhook') {
      return {
        origin: 'on_device',
        durationMs: Math.round(performance.now() - started),
        output: {
          status: 'not_sent',
          note: 'Webhook tools run on a server. This browser preview does not call your webhook.',
          wouldPostTo: meta.webhookUrl ?? null,
          withBody: args,
        },
      };
    }
    const result = await this.ask(
      {
        question: `Tool ${toolName} was called with ${JSON.stringify(args)}. Find the matching rate and any minimum fee in the files, then give the total with the file and row.`,
        privateMode: false,
        history: [],
      },
      getLivePolicy(),
      { onToken: () => {}, allowCloudOnce: true }
    );
    return {
      origin: result.decision.origin,
      durationMs: result.durationMs,
      output: { answer: result.answer, sources: result.sources.map((s) => `${s.docName} (${s.locator})`) },
    };
  }
}

function keepRelevant(ps: Passage[], ratio: number): Passage[] {
  if (ps.length === 0) return ps;
  const floor = ps[0].score * ratio;
  return ps.filter((p) => p.score >= floor);
}

function dedupe(ps: Passage[]): Passage[] {
  const seen = new Set<string>();
  return ps.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}
