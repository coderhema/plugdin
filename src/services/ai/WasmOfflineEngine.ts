import type { AssistantProfile, KnowledgeDocument } from '../../types';
import type { Source } from './types';
import { adapterStorageKey } from '../session/persistence';

/**
 * Self-contained WebAssembly 1.0 kernel (dot_i32) operating on linear memory.
 * Runs 100% offline with zero network fetches — compiles & instantiates in <2ms.
 *
 * Signature: dot_i32(ptrA: i32, ptrB: i32, len: i32) -> i32
 * Computes quantized dot product across `len` int32 lanes in WASM linear memory.
 */
const WASM_DOT_KERNEL_BYTES = new Uint8Array([
  // Magic "\0asm" + version 1
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  // Type section: (i32, i32, i32) -> (i32)
  0x01, 0x08, 0x01, 0x60, 0x03, 0x7f, 0x7f, 0x7f, 0x01, 0x7f,
  // Import section: env.mem (memory min 1 page = 64 KiB)
  0x02, 0x0c, 0x01, 0x03, 0x65, 0x6e, 0x76, 0x03, 0x6d, 0x65, 0x6d, 0x02, 0x00, 0x01,
  // Function section: 1 function of type 0
  0x03, 0x02, 0x01, 0x00,
  // Export section: "dot_i32" -> func 0
  0x07, 0x0b, 0x01, 0x07, 0x64, 0x6f, 0x74, 0x5f, 0x69, 0x33, 0x32, 0x00, 0x00,
  // Code section: 1 body (56 bytes)
  0x0a, 0x3a, 0x01, 0x38,
  // Locals: 2 x i32 ($sum = local 3, $i = local 4)
  0x01, 0x02, 0x7f,
  // block $break
  0x02, 0x40,
  // loop $cont
  0x03, 0x40,
  // if ($i >= $n) break
  0x20, 0x04, 0x20, 0x02, 0x4f, 0x0d, 0x01,
  // $sum += mem[$a + ($i << 2)] * mem[$b + ($i << 2)]
  0x20, 0x03,
  0x20, 0x00, 0x20, 0x04, 0x41, 0x02, 0x74, 0x6a, 0x28, 0x02, 0x00,
  0x20, 0x01, 0x20, 0x04, 0x41, 0x02, 0x74, 0x6a, 0x28, 0x02, 0x00,
  0x6c, 0x6a, 0x21, 0x03,
  // $i += 1
  0x20, 0x04, 0x41, 0x01, 0x6a, 0x21, 0x04,
  // continue
  0x0c, 0x00,
  // end loop, end block
  0x0b, 0x0b,
  // return $sum
  0x20, 0x03,
  // end func
  0x0b,
]);

const VECTOR_DIM = 128;
const BYTES_PER_VEC = VECTOR_DIM * 4;

export type OfflineIntent =
  | 'greeting'
  | 'thanks_bye'
  | 'identity_help'
  | 'offline_explain'
  | 'list_files'
  | 'tool_quote'
  | 'qa_rag';

interface WasmExports {
  dot_i32: (ptrA: number, ptrB: number, len: number) => number;
}

interface IntentPrototype {
  intent: Exclude<OfflineIntent, 'qa_rag'>;
  samples: string[];
  minScore: number;
}

const BASE_INTENT_PROTOTYPES: IntentPrototype[] = [
  {
    intent: 'greeting',
    minScore: 18,
    samples: [
      'hi hello hey howdy yo greetings sup',
      'good morning good afternoon good evening',
      'hello there hi there hey there',
      'how are you doing today',
      'whats up how far',
    ],
  },
  {
    intent: 'thanks_bye',
    minScore: 18,
    samples: [
      'thanks thank you appreciate it cheers',
      'bye goodbye see you later take care',
      'awesome great thanks a lot',
    ],
  },
  {
    intent: 'identity_help',
    minScore: 20,
    samples: [
      'who are you what is your name introduce yourself',
      'what can you do help me get started',
      'how do i use plugdin what are you for',
    ],
  },
  {
    intent: 'offline_explain',
    minScore: 20,
    samples: [
      'how does offline mode work without internet',
      'how do you work offline webassembly wasm',
      'on device local model browser privacy offline',
    ],
  },
  {
    intent: 'list_files',
    minScore: 18,
    samples: [
      'what files do we have list all documents',
      'which files are confidential locked on device',
      'show my uploaded files spreadsheets pdfs',
    ],
  },
  {
    intent: 'tool_quote',
    minScore: 20,
    samples: [
      'quote calculate freight cost estimate kg to abuja ibadan port harcourt',
      'how much for kg cargo shipment express van delivery',
    ],
  },
];

function hashToken(token: string): number {
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function tokenize(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
  if (!cleaned) return [];
  const words = cleaned.split(/\s+/).filter(Boolean);
  const features: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    features.push(w);
    if (i + 1 < words.length) {
      features.push(`${w}_${words[i + 1]}`);
    }
    if (w.length >= 4) {
      features.push(`p3:${w.slice(0, 3)}`);
    }
  }
  return features;
}

function encodeQuantizedVector(text: string, weightScale = 4): Int32Array {
  const vec = new Int32Array(VECTOR_DIM);
  const tokens = tokenize(text);
  for (const tok of tokens) {
    const h = hashToken(tok);
    const bucket = h & (VECTOR_DIM - 1);
    const sign = (h & 0x80000000) !== 0 ? -1 : 1;
    // Exact word tokens carry stronger weight than prefix n-grams
    const boost = tok.startsWith('p3:') ? 1 : tok.includes('_') ? weightScale + 2 : weightScale;
    vec[bucket] += sign * boost;
  }
  return vec;
}

export interface WasmAgentReply {
  intent: OfflineIntent;
  answer: string;
  sources: Source[];
  reason: string;
  wasmLatencyMs: number;
  usedWasm: boolean;
}

class WasmOfflineEngine {
  private memory: WebAssembly.Memory | null = null;
  private exports: WasmExports | null = null;
  private initPromise: Promise<boolean> | null = null;
  private intentWeights = new Map<Exclude<OfflineIntent, 'qa_rag'>, Int32Array>();
  private docVectors = new Map<string, Int32Array>();
  private adapterRevision = 0;

  constructor() {
    this.buildBaseWeights();
  }

  private buildBaseWeights(customAgentName?: string): void {
    this.intentWeights.clear();
    for (const proto of BASE_INTENT_PROTOTYPES) {
      const combined = new Int32Array(VECTOR_DIM);
      const samples =
        proto.intent === 'greeting' && customAgentName
          ? [...proto.samples, `hi ${customAgentName} hello ${customAgentName} hey ${customAgentName}`]
          : proto.samples;
      for (const s of samples) {
        const v = encodeQuantizedVector(s, 4);
        for (let i = 0; i < VECTOR_DIM; i++) {
          combined[i] += v[i];
        }
      }
      this.intentWeights.set(proto.intent, combined);
    }
  }

  public async ensureReady(): Promise<boolean> {
    if (this.exports) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        if (typeof WebAssembly === 'undefined') return false;
        const mem = new WebAssembly.Memory({ initial: 2, maximum: 8 });
        const result = await WebAssembly.instantiate(WASM_DOT_KERNEL_BYTES, {
          env: { mem },
        });
        const dotFn = (result.instance.exports as unknown as WasmExports).dot_i32;
        if (typeof dotFn !== 'function') return false;
        this.memory = mem;
        this.exports = { dot_i32: dotFn };
        return true;
      } catch {
        return false;
      }
    })();

    return this.initPromise;
  }

  public isWasmActive(): boolean {
    return this.exports !== null;
  }

  /**
   * Adapts quantized local weights to the user's business profile & uploaded files
   * and caches the lightweight adapter metadata in localStorage for offline boots.
   */
  public syncLocalAdapter(assistant: AssistantProfile, docs: KnowledgeDocument[]): void {
    this.buildBaseWeights(assistant.name);
    this.docVectors.clear();

    for (const doc of docs) {
      if (doc.status !== 'indexed') continue;
      const text = `${doc.name.replace(/[_.-]+/g, ' ')} ${doc.keywords.join(' ')} ${doc.summary}`;
      this.docVectors.set(doc.id, encodeQuantizedVector(text, 5));
    }

    this.adapterRevision += 1;
    try {
      window.localStorage.setItem(
        adapterStorageKey(),
        JSON.stringify({
          agent: assistant.name,
          company: assistant.companyName,
          docsIndexed: this.docVectors.size,
          revision: this.adapterRevision,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage limits
    }
  }

  private dotProduct(a: Int32Array, b: Int32Array): number {
    if (this.exports && this.memory) {
      const view = new Int32Array(this.memory.buffer);
      view.set(a, 0);
      view.set(b, VECTOR_DIM);
      return this.exports.dot_i32(0, BYTES_PER_VEC, VECTOR_DIM);
    }
    let sum = 0;
    for (let i = 0; i < VECTOR_DIM; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }

  public async classifyIntent(
    question: string,
    assistant: AssistantProfile
  ): Promise<{ intent: OfflineIntent; score: number; wasmLatencyMs: number; usedWasm: boolean }> {
    const started = performance.now();
    const usedWasm = await this.ensureReady();
    const trimmed = question.trim();
    const lower = trimmed.toLowerCase();

    // Fast exact checks for short greetings so "hi", "hello", "hey Ada" always hit cleanly
    const cleanWords = lower.replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
    const greetSet = new Set([
      'hi',
      'hello',
      'hey',
      'howdy',
      'yo',
      'hiya',
      'greetings',
      'morning',
      'afternoon',
      'evening',
      'good',
      'there',
      assistant.name.toLowerCase(),
    ]);
    if (
      cleanWords.length > 0 &&
      cleanWords.length <= 4 &&
      cleanWords.every((w) => greetSet.has(w)) &&
      cleanWords.some((w) => w !== assistant.name.toLowerCase())
    ) {
      return {
        intent: 'greeting',
        score: 99,
        wasmLatencyMs: Math.max(0.2, Number((performance.now() - started).toFixed(2))),
        usedWasm,
      };
    }

    // Check explicit numeric quote pattern like "quote 600kg to Abuja"
    if (/\b\d+\s*kg\b/i.test(lower) && /\b(quote|cost|price|much|calculate|estimate|abuja|ibadan|port harcourt)\b/i.test(lower)) {
      return {
        intent: 'tool_quote',
        score: 95,
        wasmLatencyMs: Math.max(0.2, Number((performance.now() - started).toFixed(2))),
        usedWasm,
      };
    }

    // Score every intent vector inside WebAssembly linear memory
    const qVec = encodeQuantizedVector(trimmed, 4);
    let bestIntent: OfflineIntent = 'qa_rag';
    let bestScore = 0;

    for (const proto of BASE_INTENT_PROTOTYPES) {
      const wVec = this.intentWeights.get(proto.intent);
      if (!wVec) continue;
      const score = this.dotProduct(qVec, wVec);
      if (score >= proto.minScore && score > bestScore) {
        bestScore = score;
        bestIntent = proto.intent;
      }
    }

    // Avoid classifying long document questions as greetings
    if (bestIntent === 'greeting' && cleanWords.length > 7) {
      bestIntent = 'qa_rag';
    }

    return {
      intent: bestIntent,
      score: bestScore,
      wasmLatencyMs: Math.max(0.2, Number((performance.now() - started).toFixed(2))),
      usedWasm,
    };
  }

  public async rankDocuments(
    question: string,
    docs: KnowledgeDocument[]
  ): Promise<KnowledgeDocument[]> {
    await this.ensureReady();
    const qVec = encodeQuantizedVector(question, 5);
    const scored: { doc: KnowledgeDocument; score: number }[] = [];

    for (const doc of docs) {
      if (doc.status !== 'indexed') continue;
      let dVec = this.docVectors.get(doc.id);
      if (!dVec) {
        const text = `${doc.name.replace(/[_.-]+/g, ' ')} ${doc.keywords.join(' ')} ${doc.summary}`;
        dVec = encodeQuantizedVector(text, 5);
        this.docVectors.set(doc.id, dVec);
      }
      const score = this.dotProduct(qVec, dVec);
      if (score >= 22) {
        scored.push({ doc, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 2).map((s) => s.doc);
  }

  public async handleAgenticTurn(
    question: string,
    assistant: AssistantProfile,
    docs: KnowledgeDocument[],
    isOffline: boolean
  ): Promise<WasmAgentReply | null> {
    const { intent, wasmLatencyMs, usedWasm } = await this.classifyIntent(question, assistant);
    if (intent === 'qa_rag') return null;

    const indexedDocs = docs.filter((d) => d.status === 'indexed');
    const confidentialDocs = indexedDocs.filter((d) => d.sensitivity === 'confidential');
    const runtimeLabel = usedWasm ? 'WebAssembly on this device' : 'local browser runtime';

    if (intent === 'greeting') {
      const modeNote = isOffline
        ? `I’m running offline right now via ${runtimeLabel}, so you can still ask about your ${indexedDocs.length} local files or run quotes.`
        : `I’m running locally via ${runtimeLabel} with ${indexedDocs.length} indexed ${
            indexedDocs.length === 1 ? 'file' : 'files'
          } ready.`;

      const answer =
        assistant.tone === 'formal'
          ? `Good day. I am ${assistant.name}, the workspace assistant for ${assistant.companyName}. ${modeNote} How may I assist you today?`
          : assistant.tone === 'warm'
            ? `Hello! Great to hear from you — I’m ${assistant.name} for ${assistant.companyName}. ${modeNote} Ask me anything from your files, or ask me to calculate a quote.`
            : `Hi! I’m ${assistant.name}, ${assistant.companyName}’s assistant. ${modeNote} Ask me about your files, rates, or say “list our files” to see what’s loaded.`;

      return {
        intent,
        answer,
        sources: [],
        reason: `Greeting handled locally via ${runtimeLabel} (${wasmLatencyMs}\u00A0ms).`,
        wasmLatencyMs,
        usedWasm,
      };
    }

    if (intent === 'thanks_bye') {
      const answer =
        assistant.tone === 'formal'
          ? `You are welcome. I remain available here on your device whenever ${assistant.companyName} needs assistance.`
          : `You’re welcome! I’m right here on this device whenever you need another check for ${assistant.companyName}.`;
      return {
        intent,
        answer,
        sources: [],
        reason: `Conversational reply handled locally via ${runtimeLabel}.`,
        wasmLatencyMs,
        usedWasm,
      };
    }

    if (intent === 'identity_help') {
      const sampleFileNames = indexedDocs
        .slice(0, 3)
        .map((d) => d.name)
        .join(', ');
      const answer = `I’m ${assistant.name}, ${assistant.companyName}’s local-first assistant. I answer questions from your uploaded files (${indexedDocs.length} indexed${
        sampleFileNames ? `, including ${sampleFileNames}` : ''
      }), keep ${confidentialDocs.length} Confidential ${
        confidentialDocs.length === 1 ? 'file' : 'files'
      } strictly on this device, and can run quick tools like lane quotes even when you’re offline.`;
      return {
        intent,
        answer,
        sources: [],
        reason: `Assistant summary generated locally via ${runtimeLabel}.`,
        wasmLatencyMs,
        usedWasm,
      };
    }

    if (intent === 'offline_explain') {
      const answer = `Plugdin keeps an embedded WebAssembly vector & intent kernel right inside your browser alongside your local file index. When you go offline, greetings, file lookup, single-file answers, Confidential document checks, and local tools (like freight quotes) keep working on this device with zero internet calls. Only huge multi-document cloud comparisons wait until you reconnect.`;
      return {
        intent,
        answer,
        sources: [],
        reason: `Offline runtime overview handled locally via ${runtimeLabel}.`,
        wasmLatencyMs,
        usedWasm,
      };
    }

    if (intent === 'list_files') {
      const wantsConfidentialOnly = question.toLowerCase().includes('confidential') || question.toLowerCase().includes('locked');
      const targetList = wantsConfidentialOnly ? confidentialDocs : indexedDocs;
      if (targetList.length === 0) {
        return {
          intent,
          answer: wantsConfidentialOnly
            ? `No files are currently marked Confidential for ${assistant.companyName}. Open Files to lock any document to this device only.`
            : `No files are indexed yet for ${assistant.companyName}. Drop PDFs or spreadsheets into Files to get started.`,
          sources: [],
          reason: `Inspected live local document index via ${runtimeLabel}.`,
          wasmLatencyMs,
          usedWasm,
        };
      }
      const lines = targetList
        .slice(0, 6)
        .map(
          (d) =>
            `${d.name} (${d.pages}\u00A0p., ${
              d.sensitivity === 'confidential' ? 'Confidential · device only' : 'Device + cloud'
            })`
        )
        .join('; ');
      return {
        intent,
        answer: wantsConfidentialOnly
          ? `${assistant.companyName} has ${targetList.length} Confidential ${
              targetList.length === 1 ? 'file' : 'files'
            } locked strictly on this device: ${lines}.`
          : `${assistant.companyName} has ${targetList.length} indexed ${
              targetList.length === 1 ? 'file' : 'files'
            } ready locally: ${lines}.`,
        sources: targetList.slice(0, 2).map((d) => ({
          docId: d.id,
          docName: d.name,
          locator: d.type === 'Sheet' ? 'sheet index' : 'file index',
          excerpt: d.summary,
        })),
        reason: `Local file-list tool executed via ${runtimeLabel} (${targetList.length} files inspected).`,
        wasmLatencyMs,
        usedWasm,
      };
    }

    if (intent === 'tool_quote') {
      const lower = question.toLowerCase();
      const weightMatch = lower.match(/(\d+(?:\.\d+)?)\s*kg/);
      const weightKg = weightMatch ? Math.max(1, Math.round(Number(weightMatch[1]))) : 500;
      const express = lower.includes('express') || lower.includes('24h') || lower.includes('urgent');
      const destination = lower.includes('ibadan')
        ? 'Ibadan'
        : lower.includes('port harcourt') || lower.includes('ph')
          ? 'Port Harcourt'
          : 'Abuja';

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

      const total = Math.max(45_000, Math.round(weightKg * basePerKg));
      const formattedTotal = `₦${total.toLocaleString('en-NG')}`;
      const rateDoc = docs.find((d) => d.id === 'doc-rates');

      return {
        intent,
        answer: `On-device quote for ${weightKg.toLocaleString('en-NG')}\u00A0kg (${
          express ? 'Express 24h van' : 'Standard haulage'
        }, Lagos → ${destination}): ₦${basePerKg.toLocaleString(
          'en-NG'
        )}/kg → ${formattedTotal} total${
          total === 45_000 ? ' (₦45,000 minimum consignment fee applied)' : ''
        }. Calculated directly via local tool on this device.`,
        sources: rateDoc
          ? [
              {
                docId: rateDoc.id,
                docName: rateDoc.name,
                locator: express ? 'row 15' : 'row 12',
                excerpt: `Lagos–${destination}: ₦${basePerKg}/kg, ₦45,000 minimum consignment fee.`,
              },
            ]
          : [],
        reason: `Agentic quote tool (calculate_lane_quote) ran locally via ${runtimeLabel}.`,
        wasmLatencyMs,
        usedWasm,
      };
    }

    return null;
  }
}

export const wasmOfflineEngine = new WasmOfflineEngine();
