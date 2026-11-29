import { describe, expect, it } from 'vitest';
import { INITIAL_ASSISTANT } from '../mock/team';
import { detectSmallTalk, isPureGreeting, smallTalkReply } from '../services/ai/smallTalk';
import type { AssistantProfile } from '../types';

const business: AssistantProfile = {
  ...INITIAL_ASSISTANT,
  name: 'Tola',
  companyName: 'Kola Bakery',
  scenario: 'business',
};

const personal: AssistantProfile = {
  ...INITIAL_ASSISTANT,
  name: 'Sam',
  companyName: 'Study notes',
  scenario: 'personal',
  tone: 'warm',
};

describe('detectSmallTalk', () => {
  it('catches short greetings, thanks, and capability questions', () => {
    expect(detectSmallTalk('hi')).toBe('greeting');
    expect(detectSmallTalk('Hello!')).toBe('greeting');
    expect(detectSmallTalk('hey Tola')).toBe('greeting');
    expect(detectSmallTalk('thanks')).toBe('thanks');
    expect(detectSmallTalk('thank you')).toBe('thanks');
    expect(detectSmallTalk('how are you')).toBe('how_are_you');
    expect(detectSmallTalk("what's up?")).toBe('how_are_you');
    expect(detectSmallTalk('what can you do')).toBe('capabilities');
    expect(detectSmallTalk('who are you')).toBe('capabilities');
  });

  it('does not swallow real file questions', () => {
    expect(detectSmallTalk('What is our price per kg to Abuja?')).toBeNull();
    expect(detectSmallTalk('What is the warehouse code for Ibadan?')).toBeNull();
    expect(detectSmallTalk('hi, what is in the policy file?')).toBeNull();
    expect(detectSmallTalk('zebra quantum pineapple')).toBeNull();
  });

  it('treats greetings and thanks as instant pure greetings', () => {
    expect(isPureGreeting('greeting')).toBe(true);
    expect(isPureGreeting('thanks')).toBe(true);
    expect(isPureGreeting('capabilities')).toBe(false);
  });
});

describe('smallTalkReply', () => {
  it('answers a business greeting with a one-line intro of what it can do', () => {
    const text = smallTalkReply('greeting', business);
    expect(text).toMatch(/Hi/);
    expect(text).toContain('Tola');
    expect(text).toContain('Kola Bakery');
    expect(text).toMatch(/files|FAQs|policies/i);
    expect(text).not.toMatch(/I do not have that/);
  });

  it('answers a personal greeting without talking like a business assistant', () => {
    const text = smallTalkReply('greeting', personal);
    expect(text).toContain('Sam');
    expect(text).toMatch(/notes|documents/i);
    expect(text).not.toMatch(/staff or customer/i);
  });
});
