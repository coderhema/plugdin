import { beforeAll, describe, expect, it } from 'vitest';
import { setLiveAssistant, setLiveOffline } from '../mock/assistantStore';
import { INITIAL_DOCUMENTS } from '../mock/documents';
import { setLiveDocuments } from '../mock/documentsStore';
import { DEFAULT_POLICY, INITIAL_ASSISTANT } from '../mock/team';
import type { GenerateOptions, Generated, ModelBackend } from '../services/ai/backend';
import { HybridAiService } from '../services/ai/HybridAiService';
import type { Origin } from '../services/ai/types';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';

class FakeBackend implements ModelBackend {
  label = 'fake';
  prompts: string[] = [];
  calls: GenerateOptions[] = [];
  deviceStatus: 'ready' | 'unavailable' = 'ready';
  reportOrigin: Origin | null = null;
  async device() {
    return { status: this.deviceStatus, detail: this.deviceStatus };
  }
  async warmup() {}
  async prepareDevice() {}
  async generate(prompt: string, opts: GenerateOptions): Promise<Generated> {
    this.prompts.push(prompt);
    this.calls.push(opts);
    const text = 'Lagos to Abuja is ₦680 per kg under 500 kg [1].';
    opts.onToken(text);
    return { text, origin: this.reportOrigin ?? opts.origin };
  }
}

beforeAll(async () => {
  await knowledgeBase.load();
  setLiveDocuments(INITIAL_DOCUMENTS);
  setLiveAssistant(INITIAL_ASSISTANT);
  setLiveOffline(false);
});

const ask = (svc: HybridAiService, q: string, over: Partial<Parameters<HybridAiService['ask']>[0]> = {}, policy = DEFAULT_POLICY, allowCloudOnce = false) =>
  svc.ask({ question: q, privateMode: false, history: [], ...over }, policy, { onToken: () => {}, allowCloudOnce });

describe('HybridAiService', () => {
  it('answers a short question on the device with a cited source', async () => {
    const b = new FakeBackend();
    const res = await ask(new HybridAiService(b, 'live'), 'What is our price per kg to Abuja?');
    expect(res.decision.origin).toBe('on_device');
    expect(res.answer).toBe('Lagos to Abuja is ₦680 per kg under 500 kg.');
    expect(res.sources[0].docId).toBe('doc-rates');
    expect(b.calls[0].origin).toBe('on_device');
    expect(b.calls[0].cloudFallbackAllowed).toBe(false); // askBeforeCloud is on: no silent fallback
    expect(b.prompts[0]).toContain('Answer only from the numbered passages');
  });

  it('sends a cross-document question to the cloud only after consent, and never includes Confidential text', async () => {
    const b = new FakeBackend();
    const svc = new HybridAiService(b, 'live');
    const q = 'Compare our Abuja rates, driver overtime rules and the 2025 corridor report to find where margins dropped';
    const plan = await svc.planRoute({ question: q, privateMode: false, history: [] }, DEFAULT_POLICY);
    expect(plan.origin).toBe('cloud');
    expect(plan.needsConsent).toBe(true);
    await expect(ask(svc, q)).rejects.toThrow(/OK before it goes to the cloud/);
    expect(b.calls).toHaveLength(0);
    const res = await ask(svc, q, {}, DEFAULT_POLICY, true);
    expect(res.decision.origin).toBe('cloud');
    expect(b.calls[0].origin).toBe('cloud');
    const confidentialText = knowledgeBase.chunksOf('doc-contract').concat(knowledgeBase.chunksOf('doc-audit-long')).map((c) => c.text);
    for (const t of confidentialText) expect(b.prompts[0]).not.toContain(t);
  });

  it('refuses to send a Confidential file to the cloud and calls no model', async () => {
    const b = new FakeBackend();
    const svc = new HybridAiService(b, 'live');
    const q = 'Summarise the full 68-page fleet insurance and customs audit schedule';
    const plan = await svc.planRoute({ question: q, privateMode: false, history: [] }, DEFAULT_POLICY);
    expect(plan.blocked).toBe('confidential_needs_cloud');
    await expect(ask(svc, q, {}, DEFAULT_POLICY, true)).rejects.toThrow(/Confidential/);
    expect(b.calls).toHaveLength(0);
  });

  it('routes to the cloud when the device model is unavailable', async () => {
    const b = new FakeBackend();
    b.deviceStatus = 'unavailable';
    const svc = new HybridAiService(b, 'live');
    const plan = await svc.planRoute({ question: 'What is our price per kg to Abuja?', privateMode: false, history: [] }, DEFAULT_POLICY);
    expect(plan.origin).toBe('cloud');
    expect(plan.reason).toMatch(/can't run the on-device model/);
  });

  it("reports where the SDK really ran, not where we planned", async () => {
    const b = new FakeBackend();
    b.reportOrigin = 'cloud';
    const res = await ask(new HybridAiService(b, 'live'), 'What is our price per kg to Abuja?', {}, { ...DEFAULT_POLICY, askBeforeCloud: false });
    expect(res.decision.origin).toBe('cloud');
    expect(res.decision.reason).toMatch(/SDK used the cloud/);
  });

  it('allows a silent cloud fallback only when policy, privacy and file labels all allow it', async () => {
    const b = new FakeBackend();
    const svc = new HybridAiService(b, 'live');
    await ask(svc, 'What is our price per kg to Abuja?', {}, { ...DEFAULT_POLICY, askBeforeCloud: false });
    expect(b.calls[0].cloudFallbackAllowed).toBe(true);
    await ask(svc, 'What is our price per kg to Abuja?', { privateMode: true }, { ...DEFAULT_POLICY, askBeforeCloud: false });
    expect(b.calls[1].cloudFallbackAllowed).toBe(false);
  });

  it('answers with the unknown-reply and no model call when nothing matches', async () => {
    const b = new FakeBackend();
    const res = await ask(new HybridAiService(b, 'live'), 'zebra quantum pineapple');
    expect(res.answer).toBe(INITIAL_ASSISTANT.unknownReply);
    expect(b.calls).toHaveLength(0);
  });

  it('blocks cloud jobs while offline', async () => {
    setLiveOffline(true);
    const b = new FakeBackend();
    b.deviceStatus = 'unavailable';
    await expect(ask(new HybridAiService(b, 'live'), 'What is our price per kg to Abuja?', {}, DEFAULT_POLICY, true)).rejects.toThrow(/offline/);
    setLiveOffline(false);
  });
});

describe('HybridAiService small talk', () => {
  it('answers a greeting without searching files or calling the model', async () => {
    const b = new FakeBackend();
    const res = await ask(new HybridAiService(b, 'live'), 'hi');
    expect(res.answer.toLowerCase()).toMatch(/^hi/);
    expect(res.answer).not.toBe(INITIAL_ASSISTANT.unknownReply);
    expect(res.answer).toMatch(/files|notes|assistant/i);
    expect(res.sources).toEqual([]);
    expect(b.calls).toHaveLength(0);
    expect(b.prompts).toHaveLength(0);
    expect(res.decision.origin).toBe('on_device');
  });

  it('explains what it can do in the current workspace, without demanding a document', async () => {
    const b = new FakeBackend();
    const res = await ask(new HybridAiService(b, 'live'), 'what can you do');
    expect(res.answer).not.toMatch(/I do not have that/);
    expect(res.answer.toLowerCase()).toMatch(/file|faq|polic|question/);
    expect(b.calls).toHaveLength(0);
  });

  it('still uses the unknown-reply when a real question matches nothing', async () => {
    const b = new FakeBackend();
    const res = await ask(new HybridAiService(b, 'live'), 'zebra quantum pineapple');
    expect(res.answer).toBe(INITIAL_ASSISTANT.unknownReply);
    expect(b.calls).toHaveLength(0);
  });
});
