import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY } from '../mock/team';
import { decideRoute, type RouteInput, type TouchedDoc } from '../services/ai/router';

const doc = (id: string, over: Partial<TouchedDoc> = {}): TouchedDoc => ({
  id,
  name: `${id}.pdf`,
  sensitivity: 'internal',
  pages: 4,
  tokens: 900,
  ...over,
});

function input(over: Partial<RouteInput> = {}): RouteInput {
  const d = doc('rates');
  return {
    question: 'What is the price per kg to Abuja?',
    historyChars: 0,
    narrowTokens: 400,
    narrowPages: 2,
    narrowDocs: [d],
    wideDocs: [d],
    explicitMentions: 0,
    noMatch: false,
    policy: DEFAULT_POLICY,
    privateMode: false,
    deviceStatus: 'ready',
    ...over,
  };
}

describe('decideRoute', () => {
  it('keeps short questions on the device', () => {
    const r = decideRoute(input());
    expect(r.origin).toBe('on_device');
    expect(r.blocked).toBeUndefined();
    expect(r.reason).toMatch(/ran on this device/);
  });

  it('sends cross-document questions to the cloud and asks first', () => {
    const docs = [doc('a', { pages: 20, tokens: 8000 }), doc('b', { pages: 28, tokens: 12000 }), doc('c', { pages: 52, tokens: 20000 })];
    const r = decideRoute(input({ question: 'Compare our rates across these files', wideDocs: docs }));
    expect(r.origin).toBe('cloud');
    expect(r.needsConsent).toBe(true);
    expect(r.docsTouched).toBe(3);
    expect(r.pagesTouched).toBe(100);
  });

  it('never sends Confidential files to the cloud, even when the job is too big', () => {
    const docs = [doc('a', { tokens: 9000 }), doc('b', { sensitivity: 'confidential', tokens: 9000 })];
    const r = decideRoute(input({ question: 'Summarise the whole audit', narrowDocs: docs, wideDocs: docs, narrowTokens: 9000 }));
    expect(r.blocked).toBe('confidential_needs_cloud');
    expect(r.reason).toMatch(/never leave this device/);
  });

  it('blocks even under always-cloud when Confidential is involved', () => {
    const d = doc('c', { sensitivity: 'confidential' });
    const r = decideRoute(input({ narrowDocs: [d], wideDocs: [d], policy: { ...DEFAULT_POLICY, mode: 'always_cloud' } }));
    expect(r.blocked).toBe('confidential_needs_cloud');
  });

  it('blocks big jobs in Private mode and in device-only mode', () => {
    const big = { narrowTokens: 9000 };
    expect(decideRoute(input({ ...big, privateMode: true })).blocked).toBe('private_mode_too_big');
    expect(decideRoute(input({ ...big, policy: { ...DEFAULT_POLICY, mode: 'device_only' } })).blocked).toBe('private_mode_too_big');
  });

  it('routes to the cloud when the browser cannot run the device model, and asks first', () => {
    const r = decideRoute(input({ deviceStatus: 'unavailable' }));
    expect(r.origin).toBe('cloud');
    expect(r.needsConsent).toBe(true);
    expect(r.reason).toMatch(/can't run the on-device model/);
  });

  it('blocks small questions in Private mode when the device model is unavailable', () => {
    expect(decideRoute(input({ deviceStatus: 'unavailable', privateMode: true })).blocked).toBe('device_unavailable');
  });

  it('does not ask for consent when the policy says not to', () => {
    const r = decideRoute(input({ deviceStatus: 'unavailable', policy: { ...DEFAULT_POLICY, askBeforeCloud: false } }));
    expect(r.needsConsent).toBe(false);
  });

  it('needs no model when nothing matched', () => {
    const r = decideRoute(input({ noMatch: true, narrowDocs: [], wideDocs: [] }));
    expect(r.origin).toBe('on_device');
    expect(r.reason).toMatch(/no model was needed/);
  });
});
