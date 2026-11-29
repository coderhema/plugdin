import { getLiveAssistant, getLiveOffline } from '../../mock/assistantStore';
import { getLiveDocuments } from '../../mock/documentsStore';
import { SCRIPTED_QAS, type ScriptedQa } from '../../mock/qa';
import type { KnowledgeDocument } from '../../types';
import { wasmOfflineEngine } from './WasmOfflineEngine';
import type {
  AiService,
  AskRequest,
  AskResult,
  DeviceStatus,
  Origin,
  Policy,
  RouteDecision,
  Source,
} from './types';

function readDeviceParam(): DeviceStatus | null {
  if (typeof window === 'undefined') return null;
  const searchParams = new URLSearchParams(window.location.search);
  let val = searchParams.get('device');
  if (!val && window.location.hash.includes('?')) {
    const hashQuery = window.location.hash.slice(window.location.hash.indexOf('?'));
    val = new URLSearchParams(hashQuery).get('device');
  }
  if (val === 'unavailable' || val === 'downloading' || val === 'ready' || val === 'downloadable') {
    return val;
  }
  return null;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Request cancelled.', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Request cancelled.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class MockAiService implements AiService {
  public readonly mode = 'demo' as const;
  public readonly engineLabel = 'Demo data';
  private internalStatus: DeviceStatus = 'ready';
  private downloadProgress = 42;

  private getDocuments(): KnowledgeDocument[] {
    return getLiveDocuments();
  }

  public async getDeviceStatus(): Promise<{
    status: DeviceStatus;
    progress?: number;
    detail: string;
  }> {
    const override = readDeviceParam();
    const status = override ?? this.internalStatus;

    if (status === 'unavailable') {
      return {
        status: 'unavailable',
        detail: 'unavailable in this browser — cloud only, asks first',
      };
    }
    if (status === 'downloading') {
      return {
        status: 'downloading',
        progress: this.downloadProgress,
        detail: `downloading ${this.downloadProgress}%`,
      };
    }
    if (status === 'downloadable') {
      return {
        status: 'downloadable',
        progress: 0,
        detail: 'model not downloaded yet',
      };
    }
    await wasmOfflineEngine.ensureReady();
    return {
      status: 'ready',
      detail: 'Browser ready',
    };
  }

  public async warmup(): Promise<void> {}

  public async prepareDevice(onProgress: (pct: number) => void): Promise<void> {
    this.internalStatus = 'downloading';
    for (let pct = this.downloadProgress; pct <= 100; pct += 12) {
      const clamped = Math.min(100, pct);
      this.downloadProgress = clamped;
      onProgress(clamped);
      await sleep(160);
    }
    this.downloadProgress = 100;
    this.internalStatus = 'ready';
    onProgress(100);
  }

  private matchQa(
    question: string,
    mentionedDocIds?: string[]
  ): {
    qa: ScriptedQa | null;
    docs: KnowledgeDocument[];
    passages: number;
    pages: number;
    explicitMention: boolean;
  } {
    const q = question.toLowerCase();
    const allDocs = this.getDocuments().filter((d) => d.status === 'indexed');

    // If the user explicitly @mentioned files, scope directly to those files
    if (mentionedDocIds && mentionedDocIds.length > 0) {
      const mentionedDocs = mentionedDocIds
        .map((id) => allDocs.find((d) => d.id === id))
        .filter((d): d is KnowledgeDocument => Boolean(d));

      if (mentionedDocs.length > 0) {
        const mentionedSet = new Set(mentionedDocs.map((d) => d.id));
        let bestQa: ScriptedQa | null = null;
        let bestScore = 0;

        for (const qa of SCRIPTED_QAS) {
          const overlaps = qa.docIds.some((id) => mentionedSet.has(id));
          if (!overlaps) continue;
          let score = 1;
          for (const kw of qa.matchAny) {
            if (q.includes(kw)) score += kw.length > 5 ? 3 : 2;
          }
          if (score > bestScore) {
            bestScore = score;
            bestQa = qa;
          }
        }

        const totalPages = mentionedDocs.reduce((acc, d) => acc + d.pages, 0);
        return {
          qa: bestScore >= 3 ? bestQa : null,
          docs: mentionedDocs,
          passages: mentionedDocs.length * 3,
          pages: totalPages,
          explicitMention: true,
        };
      }
    }

    let bestQa: ScriptedQa | null = null;
    let bestScore = 0;

    for (const qa of SCRIPTED_QAS) {
      let score = 0;
      for (const kw of qa.matchAny) {
        if (q.includes(kw)) {
          score += kw.length > 5 ? 3 : 2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestQa = qa;
      }
    }

    if (bestQa && bestScore >= 2) {
      const matchedDocs = bestQa.docIds
        .map((id) => allDocs.find((d) => d.id === id))
        .filter((d): d is KnowledgeDocument => Boolean(d));

      const pages =
        matchedDocs.length > 0
          ? bestQa.pagesOverride ?? matchedDocs.reduce((acc, d) => acc + d.pages, 0)
          : 0;

      return {
        qa: bestQa,
        docs: matchedDocs,
        passages: matchedDocs.length > 0 ? bestQa.passagesCount : 0,
        pages,
        explicitMention: false,
      };
    }

    // Fallback keyword match against live documents
    const matchedDocs = allDocs.filter((doc) =>
      doc.keywords.some((kw) => q.includes(kw.toLowerCase()))
    );
    const pages = matchedDocs.reduce((acc, d) => acc + d.pages, 0);
    return {
      qa: null,
      docs: matchedDocs,
      passages: matchedDocs.length > 0 ? matchedDocs.length * 2 : 0,
      pages,
      explicitMention: false,
    };
  }

  public async planRoute(req: AskRequest, policy: Policy): Promise<RouteDecision> {
    const { status } = await this.getDeviceStatus();
    const assistant = getLiveAssistant();
    const hasMentions = Boolean(req.mentionedDocIds && req.mentionedDocIds.length > 0);
    const agentIntent = hasMentions
      ? { intent: 'qa_rag' as const, score: 0, wasmLatencyMs: 0.2, usedWasm: true }
      : await wasmOfflineEngine.classifyIntent(req.question, assistant);

    // Local agentic intents (greetings, offline info, file list, local quote tool) run directly on-device via WASM
    if (agentIntent.intent !== 'qa_rag' && status !== 'unavailable') {
      const runtime = agentIntent.usedWasm ? 'WebAssembly on this device' : 'local browser runtime';
      return {
        origin: 'on_device',
        reason: `Handled locally via ${runtime} (${agentIntent.wasmLatencyMs}\u00A0ms).`,
        estTokens: Math.max(16, Math.ceil(req.question.length / 4) + 32),
        docsTouched: agentIntent.intent === 'list_files' ? this.getDocuments().length : 0,
        pagesTouched: 0,
      };
    }

    const { docs, passages, pages } = this.matchQa(req.question, req.mentionedDocIds);

    const docsTouched = docs.length;
    const estTokens = Math.ceil(req.question.length / 4) + 450 * passages;
    const hasConfidential = docs.some((d) => d.sensitivity === 'confidential');
    const exceedsDevice =
      estTokens > 5000 || docsTouched > policy.cloudAboveDocs || pages > policy.cloudAbovePages;

    const docWord = docsTouched === 1 ? 'document' : 'documents';

    // Device unavailable branch
    if (status === 'unavailable' && policy.mode !== 'always_cloud') {
      if (hasConfidential) {
        return {
          origin: 'on_device',
          reason:
            'This question touches a Confidential document, and this browser can’t run the on-device model.',
          estTokens,
          docsTouched,
          pagesTouched: pages,
          blocked: 'confidential_needs_cloud',
        };
      }
      if (req.privateMode || policy.mode === 'device_only') {
        return {
          origin: 'on_device',
          reason:
            'This browser can’t run the on-device model, and your privacy setting blocks cloud routing.',
          estTokens,
          docsTouched,
          pagesTouched: pages,
          blocked: 'device_unavailable',
        };
      }
      return {
        origin: 'cloud',
        reason: 'This browser can’t run the on-device model.',
        estTokens,
        docsTouched,
        pagesTouched: pages,
        needsConsent: policy.askBeforeCloud,
      };
    }

    // Always cloud policy
    if (policy.mode === 'always_cloud') {
      if (hasConfidential) {
        return {
          origin: 'on_device',
          reason:
            'Touched a Confidential document: Confidential files are never sent to the cloud.',
          estTokens,
          docsTouched,
          pagesTouched: pages,
          blocked: 'confidential_needs_cloud',
        };
      }
      if (req.privateMode) {
        return {
          origin: 'on_device',
          reason:
            'Workspace policy is set to always cloud, but Private mode keeps this question on your device.',
          estTokens,
          docsTouched,
          pagesTouched: pages,
          blocked: 'private_mode_too_big',
        };
      }
      return {
        origin: 'cloud',
        reason: `Policy is set to always cloud (${docsTouched} ${docWord}, ${pages} pages).`,
        estTokens,
        docsTouched,
        pagesTouched: pages,
        needsConsent: policy.askBeforeCloud,
      };
    }

    // Device-only policy
    if (policy.mode === 'device_only') {
      if (exceedsDevice) {
        if (hasConfidential) {
          return {
            origin: 'on_device',
            reason: `Touched ${docsTouched} Confidential ${docWord} (${pages} pages): too big for the device, and Confidential files are never sent to the cloud.`,
            estTokens,
            docsTouched,
            pagesTouched: pages,
            blocked: 'confidential_needs_cloud',
          };
        }
        return {
          origin: 'on_device',
          reason: `Compared ${docsTouched} ${docWord} (${pages} pages): too big for the device, and policy is set to device only.`,
          estTokens,
          docsTouched,
          pagesTouched: pages,
          blocked: 'private_mode_too_big',
        };
      }
      return {
        origin: 'on_device',
        reason: `Short question, ${passages || 1} passages, device-only policy: ran on this device.`,
        estTokens,
        docsTouched,
        pagesTouched: pages,
      };
    }

    // Device-first policy (default)
    if (exceedsDevice) {
      if (hasConfidential) {
        return {
          origin: 'on_device',
          reason: `Touched a Confidential document (${pages} pages): too big for the device, and Confidential files are never sent to the cloud.`,
          estTokens,
          docsTouched,
          pagesTouched: pages,
          blocked: 'confidential_needs_cloud',
        };
      }
      if (req.privateMode) {
        return {
          origin: 'on_device',
          reason: `Compared ${docsTouched} ${docWord} (${pages} pages): too big for the device, and Private mode blocks cloud routing.`,
          estTokens,
          docsTouched,
          pagesTouched: pages,
          blocked: 'private_mode_too_big',
        };
      }
      return {
        origin: 'cloud',
        reason: `Compared ${docsTouched} ${docWord} (${pages} pages): too big for the device, sent to the cloud.`,
        estTokens,
        docsTouched,
        pagesTouched: pages,
        needsConsent: policy.askBeforeCloud,
      };
    }

    if (hasConfidential) {
      return {
        origin: 'on_device',
        reason: `Short question, ${passages} passages, Confidential file kept local: ran on this device.`,
        estTokens,
        docsTouched,
        pagesTouched: pages,
      };
    }

    if (docsTouched === 0) {
      return {
        origin: 'on_device',
        reason: 'Short question, no large files matched: ran on this device.',
        estTokens,
        docsTouched,
        pagesTouched: pages,
      };
    }

    return {
      origin: 'on_device',
      reason: `Short question, ${passages} passages, nothing Confidential: ran on this device.`,
      estTokens,
      docsTouched,
      pagesTouched: pages,
    };
  }

  public async ask(
    req: AskRequest,
    policy: Policy,
    opts: { onToken: (t: string) => void; allowCloudOnce?: boolean; signal?: AbortSignal }
  ): Promise<AskResult> {
    const started = performance.now();
    let decision = await this.planRoute(req, policy);

    if (req.question.toLowerCase().includes('simulate error')) {
      await sleep(500, opts.signal);
      throw new Error('Could not reach the cloud worker. Try sending the question again or switch to Private mode.');
    }

    if (decision.blocked === 'confidential_needs_cloud') {
      throw new Error('Confidential documents cannot be sent to the cloud. Narrow the question to one section.');
    }

    if (
      (decision.blocked === 'private_mode_too_big' || decision.blocked === 'device_unavailable') &&
      opts.allowCloudOnce
    ) {
      decision = {
        ...decision,
        origin: 'cloud',
        blocked: undefined,
        needsConsent: false,
        reason: `Allowed cloud once for this question (${decision.docsTouched} documents, ${decision.pagesTouched ?? 0} pages).`,
      };
    } else if (decision.blocked) {
      throw new Error(decision.reason);
    }

    const assistant = getLiveAssistant();
    const allDocs = this.getDocuments();
    const hasMentions = Boolean(req.mentionedDocIds && req.mentionedDocIds.length > 0);
    const agentReply =
      !hasMentions && decision.origin === 'on_device'
        ? await wasmOfflineEngine.handleAgenticTurn(
            req.question,
            assistant,
            allDocs,
            getLiveOffline()
          )
        : null;

    let fullAnswer: string;
    let sources: Source[] = [];

    if (agentReply) {
      fullAnswer = agentReply.answer;
      sources = agentReply.sources;
      decision = {
        ...decision,
        reason: agentReply.reason,
      };
    } else {
      const { qa, docs, explicitMention } = this.matchQa(req.question, req.mentionedDocIds);
      const rankedDocs =
        docs.length > 0 ? docs : await wasmOfflineEngine.rankDocuments(req.question, allDocs);

      if (qa && docs.length > 0) {
        fullAnswer = qa.answer;
        const docIdSet = new Set(docs.map((d) => d.id));
        sources = qa.sources.filter((s) => docIdSet.has(s.docId));
        if (sources.length === 0) {
          sources = docs.map((d) => ({
            docId: d.id,
            docName: d.name,
            locator: d.type === 'Sheet' ? 'row 1' : 'p. 1',
            excerpt: d.summary,
          }));
        }
      } else if (explicitMention && docs.length > 1) {
        const summaries = docs
          .map((d) => `${d.name} (${d.pages}\u00A0p.): ${d.summary}`)
          .join(' ');
        fullAnswer = `Comparing the ${docs.length} files you mentioned — ${summaries} Ask about a specific figure, clause, or row if you want a narrower breakdown.`;
        sources = docs.map((d) => ({
          docId: d.id,
          docName: d.name,
          locator: d.type === 'Sheet' ? 'row 1' : 'p. 1',
          excerpt: d.summary,
        }));
      } else if (rankedDocs.length > 0) {
        const primary = rankedDocs[0];
        fullAnswer = `From ${primary.name} (${primary.pages}\u00A0pages${
          primary.sensitivity === 'confidential' ? ', Confidential · on-device' : ''
        }): ${primary.summary} Ask a narrower question if you want a specific line item or clause.`;
        sources = [
          {
            docId: primary.id,
            docName: primary.name,
            locator: primary.type === 'Sheet' ? 'row 1' : 'p. 1',
            excerpt: primary.summary,
          },
        ];
      } else {
        fullAnswer =
          assistant.unknownReply ||
          `I could not find an answer to that in ${assistant.companyName}’s current files. Upload the relevant guide or sheet in Files so I can read it.`;
        sources = [];
      }
    }

    const targetMs = agentReply
      ? 260 + Math.floor(Math.random() * 240) // Snappy 260–500 ms for local WASM agent turns
      : decision.origin === 'on_device'
        ? 850 + Math.floor(Math.random() * 750) // 850–1,600 ms
        : 2000 + Math.floor(Math.random() * 1400); // 2,000–3,400 ms

    const initialWait = Math.round(targetMs * 0.35);
    await sleep(initialWait, opts.signal);

    const words = fullAnswer.split(' ');
    const remainingMs = targetMs - initialWait;
    const perWordMs = Math.max(16, Math.floor(remainingMs / Math.max(1, words.length)));

    for (let i = 0; i < words.length; i++) {
      const chunk = i === 0 ? words[i] : ` ${words[i]}`;
      opts.onToken(chunk);
      await sleep(perWordMs, opts.signal);
    }

    const durationMs = Math.max(700, Math.round(performance.now() - started));
    return {
      decision: { ...decision, needsConsent: false },
      answer: fullAnswer,
      sources,
      durationMs,
    };
  }

  public async draftToneSample(
    tone: 'plain' | 'formal' | 'warm',
    rules: string[]
  ): Promise<string> {
    await sleep(180);
    const activeRule = rules.find((r) => r.trim().length > 0);
    const ruleNote = activeRule ? ` (Following your rule: “${activeRule.trim()}”)` : '';

    if (tone === 'formal') {
      return `Per Lagos_Abuja_Rate_Card_2026.xlsx (row 12), standard palletised freight from Lagos to Abuja is billed at ₦680 per kg below 500\u00A0kg and ₦540 per kg at 500\u00A0kg or above, subject to a ₦45,000 minimum consignment charge.${ruleNote}`;
    }
    if (tone === 'warm') {
      return `Happy to check that for you. Lagos to Abuja pallet cargo is ₦680 per kg under 500\u00A0kg, or ₦540 per kg once you hit 500\u00A0kg, with a ₦45,000 minimum per booking (Lagos_Abuja_Rate_Card_2026.xlsx, row 12).${ruleNote}`;
    }
    return `Lagos to Abuja costs ₦680 per kg under 500\u00A0kg, and ₦540 per kg at 500\u00A0kg or more. Minimum consignment fee is ₦45,000. Source: Lagos_Abuja_Rate_Card_2026.xlsx, row 12.${ruleNote}`;
  }

  public async runTool(
    toolName: string,
    args: unknown,
    _meta?: { handlerType: 'knowledge' | 'webhook'; webhookUrl?: string }
  ): Promise<{ origin: Origin; output: unknown; durationMs: number }> {
    const started = performance.now();
    const record = (typeof args === 'object' && args !== null ? args : {}) as Record<
      string,
      unknown
    >;

    if (toolName === 'calculate_lane_quote') {
      await sleep(740);
      const destination = String(record.destination ?? 'Abuja');
      const weightKg = Number(record.weightKg ?? 500);
      const express = Boolean(record.express);

      const basePerKg =
        destination === 'Ibadan'
          ? express
            ? 510
            : 320
          : destination === 'Port Harcourt'
            ? express
              ? 1050
              : 740
            : express
              ? 920
              : weightKg >= 500
                ? 540
                : 680;

      const subtotal = Math.max(45_000, Math.round(weightKg * basePerKg));
      return {
        origin: 'on_device',
        durationMs: Math.round(performance.now() - started),
        output: {
          lane: `Lagos → ${destination}`,
          weightKg,
          service: express ? 'Express 24h van' : 'Standard road haulage',
          ratePerKgNgn: basePerKg,
          totalEstimateNgn: subtotal,
          minimumApplied: subtotal === 45_000,
          source: 'Lagos_Abuja_Rate_Card_2026.xlsx (row 12)',
        },
      };
    }

    if (toolName === 'check_waybill_status') {
      await sleep(1350);
      const waybillId = String(record.waybillId ?? 'OKF-40821');
      return {
        origin: 'cloud',
        durationMs: Math.round(performance.now() - started),
        output: {
          waybillId,
          truckPlate: 'LAG-482-XJ',
          driver: 'Sani Abdullahi',
          lastCheckpoint: 'Lokoja Rest Depot (Mandatory 8h rest logged)',
          etaAbuja: '2026-11-28T13:30:00+01:00',
          status: 'In transit',
        },
      };
    }

    await sleep(920);
    return {
      origin: 'on_device',
      durationMs: Math.round(performance.now() - started),
      output: {
        tool: toolName,
        receivedArgs: record,
        result: 'Executed against Okafor Freight indexed files.',
      },
    };
  }
}
