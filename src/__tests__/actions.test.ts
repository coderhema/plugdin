import { describe, expect, it, beforeEach } from 'vitest';
import { detectActionKinds, looksLikeAction } from '../services/actions/detect';
import {
  dateTimeInputsToIso,
  formatEventRange,
  formatHistoryTime,
  formatIsoInText,
  isoToDateInput,
  parseEventTime,
} from '../services/actions/dates';
import { executeStep, resetLocalActions, getLocalActions } from '../services/actions/execute';
import { applyStepEdits, planActions } from '../services/actions/plan';
import { plannerSafeContext, redactExcerpt } from '../services/actions/redact';
import { explainAuthError } from '../services/google/auth';
import type { ActionStep } from '../services/actions/types';

function pending(partial: Partial<ActionStep> & Pick<ActionStep, 'kind' | 'args'>): ActionStep {
  return {
    id: partial.id ?? 'step-1',
    kind: partial.kind,
    title: partial.title ?? partial.kind,
    where: partial.where ?? 'test',
    details: partial.details ?? [],
    args: partial.args,
    status: 'pending',
    requiresWrite: true,
    confidential: partial.confidential ?? null,
    includeRedacted: partial.includeRedacted ?? false,
  };
}

describe('looksLikeAction', () => {
  it('detects a multi-step meeting and email request', () => {
    const q = 'Schedule a meeting with the Lagos team Friday 10am and email them the agenda from policy.pdf';
    expect(looksLikeAction(q)).toBe(true);
    const kinds = detectActionKinds(q);
    expect(kinds).toContain('create_calendar_event');
    expect(kinds).toContain('draft_email');
  });

  it('does not treat a policy question as an email action', () => {
    expect(looksLikeAction('What is our email policy?')).toBe(false);
    expect(looksLikeAction('What is our return or refund policy?')).toBe(false);
  });

  it('detects sheet, drive, and local task intents', () => {
    expect(detectActionKinds('Log today’s sales figures 12, 8, 3 in a new spreadsheet')).toContain('append_sheet_row');
    expect(detectActionKinds('Search Drive for the latest policy document')).toContain('search_drive');
    expect(detectActionKinds('Add a task to review my notes this weekend')).toContain('create_task');
  });
});

describe('parseEventTime', () => {
  it('parses Friday 10am in Africa/Lagos as the next Friday', () => {
    // Wednesday 25 Nov 2026 09:00 UTC = 10:00 WAT
    const now = new Date('2026-11-25T09:00:00Z');
    const parsed = parseEventTime('Schedule a meeting Friday 10am', now, 'Africa/Lagos');
    expect(parsed).not.toBeNull();
    expect(parsed?.start).toContain('2026-11-27T10:00:00+01:00');
    expect(parsed?.end).toContain('2026-11-27T11:00:00+01:00');
    expect(parsed?.timeZone).toBe('Africa/Lagos');
  });
});

describe('heuristic planner', () => {
  it('plans calendar + email without calling the cloud', async () => {
    const plan = await planActions({
      question: 'Schedule a meeting with the Lagos team Friday 10am and email them the agenda from policy.pdf',
      documents: [{ id: 'doc-1', name: 'policy.pdf', sensitivity: 'internal' }],
      team: [{ name: 'Amaka', email: 'amaka@example.com' }],
      now: new Date('2026-11-25T09:00:00Z'),
      timeZone: 'Africa/Lagos',
      allowCloudPlanner: false,
    });
    expect(plan).not.toBeNull();
    expect(plan?.planner).toBe('heuristic');
    const kinds = plan!.steps.map((s) => s.kind);
    expect(kinds).toContain('create_calendar_event');
    expect(kinds).toContain('draft_email');
    const event = plan!.steps.find((s) => s.kind === 'create_calendar_event')!;
    expect(event.args.start).toContain('2026-11-27T10:00:00+01:00');
    expect(event.args.title.toLowerCase()).toMatch(/lagos/);
    const email = plan!.steps.find((s) => s.kind === 'draft_email')!;
    expect(email.args.to).toContain('amaka@example.com');
    expect(email.args.fileName).toBe('policy.pdf');
  });

  it('marks a confidential file on an email draft so it is not sent without approval', async () => {
    const plan = await planActions({
      question: 'Draft an email to the team with the agenda from secret.pdf',
      documents: [{ id: 'c1', name: 'secret.pdf', sensitivity: 'confidential' }],
      allowCloudPlanner: false,
    });
    const email = plan?.steps.find((s) => s.kind === 'draft_email');
    expect(email?.confidential?.docName).toBe('secret.pdf');
    expect(email?.includeRedacted).toBe(false);
  });
});

describe('redaction', () => {
  it('strips emails and phones from excerpts', () => {
    const { text, changed } = redactExcerpt('Call Ada on +234 801 234 5678 or ada@okafor.test about WH-IB-4291');
    expect(changed).toBe(true);
    expect(text).not.toMatch(/ada@okafor\.test/);
    expect(text).not.toMatch(/234 801/);
    expect(text).toContain('WH-IB-4291');
    expect(text).toContain('[email]');
    expect(text).toContain('[phone]');
  });

  it('never puts confidential file contents into the cloud planner context', () => {
    const context = plannerSafeContext({
      question: 'Email the agenda',
      fileNames: ['policy.pdf', 'payroll.csv'],
      confidentialNames: ['payroll.csv'],
      publicExcerpts: ['Section 2: standup is Fridays at 10am'],
    });
    expect(context).toContain('payroll.csv');
    expect(context).toContain('Confidential files');
    expect(context).toContain('standup is Fridays');
    expect(context).not.toMatch(/salary|NIN|account number/i);
  });
});

describe('executeStep dry-run', () => {
  beforeEach(() => resetLocalActions());

  it('does not call Google when no access token is present', async () => {
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      throw new Error('network should not be used in dry-run');
    }) as typeof fetch;
    try {
      const event = await executeStep(
        pending({
          kind: 'create_calendar_event',
          args: { title: 'Standup', start: '2026-11-27T10:00:00+01:00', end: '2026-11-27T11:00:00+01:00' },
        }),
        { accessToken: null, dryRun: true, documents: [] }
      );
      expect(event.ok).toBe(true);
      expect(event.dryRun).toBe(true);
      expect(event.summary).toMatch(/Preview, not sent/);
      expect(event.summary).toMatch(/Fri, Nov 27/);
      expect(event.summary).toMatch(/10:00/);
      expect(event.summary).not.toMatch(/2026-11-27T10:00:00/);
      expect(calls).toEqual([]);

      const draft = await executeStep(
        pending({
          kind: 'draft_email',
          args: { to: 'team@example.com', subject: 'Agenda', body: 'Hello' },
        }),
        { accessToken: null, dryRun: true, documents: [] }
      );
      expect(draft.ok).toBe(true);
      expect(draft.dryRun).toBe(true);
      expect(draft.summary).toMatch(/never sent/i);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('blocks a live confidential email draft until a redacted excerpt is approved', async () => {
    const result = await executeStep(
      pending({
        kind: 'draft_email',
        args: { to: 'team@example.com', subject: 'Agenda', body: '', fileId: 'c1', fileName: 'secret.pdf' },
        confidential: { docId: 'c1', docName: 'secret.pdf' },
        includeRedacted: false,
      }),
      { accessToken: 'fake-token', dryRun: false, documents: [{ id: 'c1', name: 'secret.pdf', sensitivity: 'confidential' }] }
    );
    expect(result.ok).toBe(false);
    expect(result.error).toBe('confidential_needs_approval');
  });

  it('saves local tasks on this device without Google', async () => {
    const result = await executeStep(
      pending({ kind: 'create_task', args: { title: 'Review notes', due: '' } }),
      { accessToken: null, dryRun: true, documents: [] }
    );
    expect(result.ok).toBe(true);
    expect(result.dryRun).toBe(false);
    expect(getLocalActions().tasks.some((t) => t.title === 'Review notes')).toBe(true);
  });

  it('applyStepEdits updates args used at approval time', () => {
    const edited = applyStepEdits(
      pending({ kind: 'draft_email', args: { to: 'a@test.com', subject: 'Hi', body: '' }, details: [{ key: 'to', label: 'To', value: 'a@test.com' }] }),
      { to: 'b@test.com' }
    );
    expect(edited.args.to).toBe('b@test.com');
    expect(edited.details[0].value).toBe('b@test.com');
  });
});

describe('explainAuthError', () => {
  it('explains a missing Firebase Auth / Google provider configuration', () => {
    const message = explainAuthError({ code: 'auth/internal-error', message: 'CONFIGURATION_NOT_FOUND' });
    expect(message).toMatch(/Google sign-in is not set up/i);
    expect(message).toMatch(/Authentication/);
  });
});

describe('friendly date formatting', () => {
  const now = new Date('2026-11-25T09:00:00Z'); // Wed 10:00 WAT

  it('collapses a same-day range and labels Africa/Lagos as WAT', () => {
    const label = formatEventRange(
      '2026-12-04T10:00:00+01:00',
      '2026-12-04T10:30:00+01:00',
      'Africa/Lagos',
      now
    );
    expect(label).toBe('Fri, Dec 4 · 10:00 – 10:30 AM WAT');
  });

  it('keeps both meridiems when a same-day range crosses noon', () => {
    const label = formatEventRange(
      '2026-12-04T10:00:00+01:00',
      '2026-12-04T13:00:00+01:00',
      'Africa/Lagos',
      now
    );
    expect(label).toBe('Fri, Dec 4 · 10:00 AM – 1:00 PM WAT');
  });

  it('keeps both dates for an overnight range', () => {
    const label = formatEventRange(
      '2026-12-04T22:00:00+01:00',
      '2026-12-05T02:00:00+01:00',
      'Africa/Lagos',
      now
    );
    expect(label).toBe('Fri, Dec 4 · 10:00 PM WAT – Sat, Dec 5 · 2:00 AM WAT');
  });

  it('uses Today and Yesterday for history timestamps', () => {
    const clock = new Date('2026-11-29T12:00:00+01:00');
    expect(formatHistoryTime('2026-11-29T11:42:00+01:00', clock, 'Africa/Lagos')).toBe('Today, 11:42 AM');
    expect(formatHistoryTime('2026-11-28T15:10:00+01:00', clock, 'Africa/Lagos')).toBe('Yesterday, 3:10 PM');
    expect(formatHistoryTime('2026-11-27T10:00:00+01:00', clock, 'Africa/Lagos')).toBe('Fri, Nov 27, 10:00 AM');
  });

  it('replaces raw ISO ranges inside a sentence', () => {
    const text = formatIsoInText(
      'Would create “Standup” at 2026-11-27T10:00:00+01:00 – 2026-11-27T11:00:00+01:00 (Africa/Lagos).',
      'Africa/Lagos',
      now
    );
    expect(text).toBe('Would create “Standup” at Fri, Nov 27 · 10:00 – 11:00 AM WAT.');
  });

  it('round-trips date and time inputs to a zoned ISO string', () => {
    const iso = dateTimeInputsToIso('2026-11-27', '10:00', 'Africa/Lagos');
    expect(iso).toBe('2026-11-27T10:00:00+01:00');
    expect(isoToDateInput(iso, 'Africa/Lagos')).toEqual({ date: '2026-11-27', time: '10:00' });
  });

  it('parses Friday 10am in America/New_York as the next Friday with the correct offset', () => {
    // Wednesday 25 Nov 2026 23:00 UTC = 18:00 EST
    const nyNow = new Date('2026-11-25T23:00:00Z');
    const parsed = parseEventTime('Friday 10am', nyNow, 'America/New_York');
    expect(parsed?.start).toBe('2026-11-27T10:00:00-05:00');
    expect(parsed?.end).toBe('2026-11-27T11:00:00-05:00');
    expect(parsed?.timeZone).toBe('America/New_York');
  });
});

describe('planner timezone', () => {
  it('resolves Friday 10am in the requested zone when planning a meeting', async () => {
    const plan = await planActions({
      question: 'Schedule a meeting Friday 10am',
      documents: [],
      now: new Date('2026-11-25T23:00:00Z'),
      timeZone: 'America/New_York',
      allowCloudPlanner: false,
    });
    const event = plan?.steps.find((s) => s.kind === 'create_calendar_event');
    expect(event?.args.start).toBe('2026-11-27T10:00:00-05:00');
    expect(event?.args.end).toBe('2026-11-27T11:00:00-05:00');
    expect(event?.args.timeZone).toBe('America/New_York');
  });
});
