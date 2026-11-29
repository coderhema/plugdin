import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../scenarios';
import { systemInstruction } from '../services/ai/prompts';
import { prepareWorkspace } from '../state/setupWorkspace';
import { INITIAL_DOCUMENTS } from '../mock/documents';
import type { AssistantProfile, BusinessSetupPayload } from '../types';

const basePayload = (over: Partial<BusinessSetupPayload> = {}): BusinessSetupPayload => ({
  companyName: '',
  assistantName: '',
  location: '',
  jobLine: '',
  policyMode: 'device_first',
  uploadedDocs: [],
  useSampleData: false,
  scenario: 'business',
  ...over,
});

describe('prepareWorkspace', () => {
  it('does not load Okafor sample files unless the user asks for the sample', () => {
    const prepared = prepareWorkspace(basePayload({ companyName: 'Kola Bakery', assistantName: 'Tola' }));
    expect(prepared.usingSampleData).toBe(false);
    expect(prepared.documents).toEqual([]);
    expect(prepared.team).toHaveLength(1);
    expect(prepared.team[0]?.name).toBe('Owner');
    expect(prepared.assistant.companyName).toBe('Kola Bakery');
    expect(prepared.assistant.scenario).toBe('business');
    expect(prepared.assistant.alwaysDo.length).toBeGreaterThan(0);
    expect(prepared.documents.some((d) => d.name.includes('Okafor'))).toBe(false);
  });

  it('uses personal defaults and a single owner, with no sample documents', () => {
    const prepared = prepareWorkspace(
      basePayload({ scenario: 'personal', assistantName: 'Sam', companyName: 'Study notes' })
    );
    expect(prepared.scenario).toBe('personal');
    expect(prepared.documents).toEqual([]);
    expect(prepared.assistant.tone).toBe('warm');
    expect(prepared.assistant.companyName).toBe('Study notes');
    expect(prepared.team[0]?.name).toBe('You');
    expect(prepared.assistant.jobLine.toLowerCase()).toMatch(/notes|documents/);
  });

  it('still loads the Okafor Freight sample when useSampleData is true', () => {
    const prepared = prepareWorkspace(basePayload({ useSampleData: true, scenario: 'business' }));
    expect(prepared.usingSampleData).toBe(true);
    expect(prepared.documents.length).toBe(INITIAL_DOCUMENTS.length);
    expect(prepared.assistant.companyName).toBe('Okafor Freight');
    expect(prepared.scenario).toBe('business');
  });
});

describe('systemInstruction', () => {
  const profile = (over: Partial<AssistantProfile> = {}): AssistantProfile => ({
    name: 'Ada',
    companyName: 'Kola Bakery',
    location: '',
    staffCount: 0,
    jobLine: SCENARIOS.business.jobLine('Kola Bakery'),
    tone: 'plain',
    alwaysDo: SCENARIOS.business.alwaysDo,
    neverDo: SCENARIOS.business.neverDo,
    unknownReply: SCENARIOS.business.unknownReply('Kola Bakery'),
    scenario: 'business',
    ...over,
  });

  it('describes a business assistant and keeps confidential files on device', () => {
    const text = systemInstruction(profile());
    expect(text).toContain('the assistant for Kola Bakery');
    expect(text).toMatch(/Confidential/i);
    expect(text).toContain('Tone: Plain, short sentences');
  });

  it('describes a private personal assistant', () => {
    const text = systemInstruction(
      profile({
        name: 'Sam',
        companyName: 'Study notes',
        jobLine: SCENARIOS.personal.jobLine('Study notes'),
        tone: 'warm',
        alwaysDo: SCENARIOS.personal.alwaysDo,
        neverDo: SCENARIOS.personal.neverDo,
        unknownReply: SCENARIOS.personal.unknownReply('Study notes'),
        scenario: 'personal',
      })
    );
    expect(text).toContain('a private assistant for the notes and documents in Study notes');
    expect(text).toContain('Tone: Warm and friendly');
    expect(text).not.toContain('the assistant for Study notes.');
  });
});

describe('scenario catalogue', () => {
  it('defines two use cases with their own setup chips and workspace starters', () => {
    expect(Object.keys(SCENARIOS)).toEqual(['business', 'personal']);
    for (const id of ['business', 'personal'] as const) {
      expect(SCENARIOS[id].setupChips.length).toBeGreaterThanOrEqual(3);
      expect(SCENARIOS[id].workspaceStarters.length).toBeGreaterThanOrEqual(3);
      expect(SCENARIOS[id].headline.length).toBeGreaterThan(8);
    }
  });
});
