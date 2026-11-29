import type { KnowledgeDocument, TeamMember } from '../../types';
import { detectActionKinds, looksLikeAction } from './detect';
import { guessTimeZone, parseEventTime, parseIso, ensureZonedIso } from './dates';
import { plannerSafeContext } from './redact';
import {
  ACTION_TITLES,
  ACTION_WHERE,
  WRITE_KINDS,
  type ActionKind,
  type ActionPlan,
  type ActionStep,
} from './types';

export { looksLikeAction };

export interface PlanContext {
  question: string;
  documents: Pick<KnowledgeDocument, 'id' | 'name' | 'sensitivity'>[];
  mentionedDocIds?: string[];
  team?: Pick<TeamMember, 'name' | 'email'>[];
  now?: Date;
  /** IANA timezone used to resolve phrases like "Friday 10am". Defaults to the environment zone. */
  timeZone?: string;
  /** When false, skip the cloud function-calling planner (tests, offline). */
  allowCloudPlanner?: boolean;
}

function planZone(ctx: PlanContext): string {
  return ctx.timeZone || guessTimeZone();
}

let stepSeq = 0;
function nextId(prefix: string): string {
  stepSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${stepSeq}`;
}

function emailsFromTeam(names: string, team: PlanContext['team']): string {
  if (!team || team.length === 0) return names;
  const lower = names.toLowerCase();
  if (/\b(the\s+)?(team|staff|everyone|them)\b/.test(lower) || !names.trim()) {
    const emails = team
      .map((m) => m.email)
      .filter(Boolean)
      .join(', ');
    if (emails) return emails;
    if (/\bthem\b/.test(lower) || !names.trim()) return 'the team';
    return names.replace(/^the\s+/i, '');
  }
  const hits = team.filter(
    (m) => lower.includes(m.name.toLowerCase()) || (m.email && lower.includes(m.email.toLowerCase()))
  );
  if (hits.length) return hits.map((m) => m.email || m.name).join(', ');
  return names;
}

function fileRef(ctx: PlanContext): { id: string; name: string; sensitivity: KnowledgeDocument['sensitivity'] } | null {
  const mentioned = (ctx.mentionedDocIds ?? [])
    .map((id) => ctx.documents.find((d) => d.id === id))
    .filter((d): d is NonNullable<typeof d> => Boolean(d));
  if (mentioned[0]) return mentioned[0];
  const fromText = ctx.documents.find((d) => ctx.question.toLowerCase().includes(d.name.toLowerCase()));
  return fromText ?? ctx.documents[0] ?? null;
}

function step(
  kind: ActionKind,
  args: Record<string, string>,
  details: ActionStep['details'],
  confidential: ActionStep['confidential']
): ActionStep {
  return {
    id: nextId('step'),
    kind,
    title: ACTION_TITLES[kind],
    where: ACTION_WHERE[kind],
    details,
    args,
    status: 'pending',
    requiresWrite: WRITE_KINDS.has(kind),
    confidential,
    includeRedacted: false,
  };
}

function heuristicSteps(ctx: PlanContext): ActionStep[] {
  const kinds = detectActionKinds(ctx.question);
  const q = ctx.question.trim();
  const file = fileRef(ctx);
  const confidential = file && file.sensitivity === 'confidential' ? { docId: file.id, docName: file.name } : null;
  const steps: ActionStep[] = [];

  for (const kind of kinds) {
    if (kind === 'create_calendar_event') {
      const when = parseEventTime(q, ctx.now, planZone(ctx));
      const whoMatch = q.match(/\bwith\s+([^,.]+?)(?=\s+(?:on|at|this|tomorrow|friday|monday|tuesday|wednesday|thursday|saturday|sunday|\d)|[,.]|$)/i);
      const who = whoMatch ? whoMatch[1].trim() : '';
      const attendees = emailsFromTeam(who || 'team', ctx.team);
      const title = who
        ? `Meeting with ${who.replace(/^the\s+/i, '')}`
        : /standup|stand-up/i.test(q)
          ? 'Standup'
          : 'Meeting';
      steps.push(
        step(
          kind,
          {
            title,
            start: when?.start ?? '',
            end: when?.end ?? '',
            timeZone: when?.timeZone ?? planZone(ctx),
            attendees,
            description: q,
          },
          [
            { key: 'title', label: 'Title', value: title },
            { key: 'start', label: 'Starts', value: when?.label ?? 'Set a start time' },
            { key: 'attendees', label: 'Attendees', value: attendees || '—' },
          ],
          null
        )
      );
    } else if (kind === 'draft_email') {
      const toMatch = q.match(/\b(?:email|mail|message|to)\s+(the\s+)?([^,.]+?)(?=\s+(?:the\s+agenda|about|from|and|,)|$)/i);
      const toRaw = (toMatch?.[2] || 'the team').trim();
      const to = emailsFromTeam(toRaw, ctx.team) || toRaw;
      const subject = /agenda/i.test(q)
        ? 'Agenda'
        : file
          ? `Notes from ${file.name}`
          : q.slice(0, 72);
      const bodyHint = file
        ? `I will fill this from ${file.name} after you approve${file.sensitivity === 'confidential' ? ' a redacted excerpt' : ''}.`
        : '';
      steps.push(
        step(
          kind,
          {
            to,
            subject,
            body: bodyHint,
            fileName: file?.name ?? '',
            fileId: file?.id ?? '',
          },
          [
            { key: 'to', label: 'To', value: to },
            { key: 'subject', label: 'Subject', value: subject },
            { key: 'body', label: 'Body', value: bodyHint || 'Edit the draft before approving.' },
          ],
          confidential && file ? confidential : null
        )
      );
    } else if (kind === 'create_sheet') {
      const titleMatch = q.match(/\b(?:called|named|titled)\s+["']?([^"'.]+)["']?/i);
      const title = titleMatch?.[1]?.trim() || 'Plugdin sheet';
      steps.push(
        step(kind, { title }, [{ key: 'title', label: 'Title', value: title }], null)
      );
    } else if (kind === 'append_sheet_row') {
      const values = extractRowValues(q);
      const title = /sales|figures|kpi/i.test(q) ? 'Plugdin figures' : 'Plugdin log';
      steps.push(
        step(
          kind,
          { values, spreadsheetTitle: title, spreadsheetId: '' },
          [
            { key: 'spreadsheetTitle', label: 'Spreadsheet', value: `${title} (new, if no id is set)` },
            { key: 'values', label: 'Row', value: values },
          ],
          null
        )
      );
    } else if (kind === 'search_drive') {
      const query = extractDriveQuery(q);
      steps.push(
        step(kind, { query }, [{ key: 'query', label: 'Search', value: query }], null)
      );
    } else if (kind === 'read_drive_doc') {
      const name = extractDriveQuery(q);
      steps.push(
        step(kind, { name }, [{ key: 'name', label: 'File', value: name }], null)
      );
    } else if (kind === 'create_task') {
      const title = q.replace(/^(please\s+)?(add|create|make|set)\s+(a\s+)?(task|to-?do|reminder)\s*(to|for)?\s*/i, '').trim() || q;
      const due = parseEventTime(q, ctx.now, planZone(ctx));
      steps.push(
        step(
          kind,
          { title, due: due?.start ?? '' },
          [
            { key: 'title', label: 'Task', value: title },
            { key: 'due', label: 'Due', value: due?.label ?? 'No due date' },
          ],
          null
        )
      );
    } else if (kind === 'create_note') {
      steps.push(
        step(kind, { title: 'Note', body: q }, [{ key: 'body', label: 'Note', value: q }], null)
      );
    } else if (kind === 'summarize_file') {
      const name = file?.name || 'the mentioned file';
      steps.push(
        step(
          kind,
          { fileName: name, fileId: file?.id ?? '', focus: /agenda/i.test(q) ? 'agenda' : 'key points' },
          [
            { key: 'fileName', label: 'File', value: name },
            { key: 'focus', label: 'Focus', value: /agenda/i.test(q) ? 'agenda' : 'key points' },
          ],
          confidential
        )
      );
    }
  }
  return steps;
}

function extractRowValues(question: string): string {
  const quoted = [...question.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
  if (quoted.length) return quoted.join(', ');
  const after = question.match(/\b(?:log|record|append|add)\s+(.+)$/i);
  return (after?.[1] || question).trim();
}

function extractDriveQuery(question: string): string {
  const m = question.match(/\b(?:find|search|look\s+(?:up|for)|locate|open|read|get)\s+(?:a\s+|the\s+)?(.+?)(?:\s+in\s+(?:google\s+)?drive|\s+from\s+drive|$)/i);
  return (m?.[1] || question).replace(/\s+in\s+(?:my\s+)?(?:google\s+)?drive\b/i, '').trim();
}


function normalizeTimeArgs(args: Record<string, string>, ctx: PlanContext): Record<string, string> {
  const zone = args.timeZone || planZone(ctx);
  const next = { ...args };
  const fix = (key: 'start' | 'end' | 'due') => {
    const value = next[key];
    if (!value) return;
    if (parseIso(value)) {
      next[key] = ensureZonedIso(value, zone);
      return;
    }
    const parsed = parseEventTime(value, ctx.now, zone);
    if (parsed) {
      next[key] = key === 'end' ? parsed.end : parsed.start;
      if (key === 'start' && !next.end) next.end = parsed.end;
    }
  };
  if (next.start || next.end || next.due) {
    next.timeZone = zone;
    fix('start');
    fix('end');
    fix('due');
  }
  return next;
}

function stepsFromFunctionCalls(
  calls: { name: string; args: Record<string, unknown> }[],
  ctx: PlanContext
): ActionStep[] {
  const file = fileRef(ctx);
  const confidential = file && file.sensitivity === 'confidential' ? { docId: file.id, docName: file.name } : null;
  const steps: ActionStep[] = [];
  for (const call of calls) {
    const kind = call.name as ActionKind;
    if (!(kind in ACTION_TITLES)) continue;
    const raw = call.args ?? {};
    let args: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      args[k] = typeof v === 'string' ? v : Array.isArray(v) ? v.map(String).join(', ') : String(v ?? '');
    }
    args = normalizeTimeArgs(args, ctx);
    const details = Object.entries(args)
      .filter(([, v]) => v)
      .slice(0, 6)
      .map(([key, value]) => ({ key, label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), value }));
    const usesFile = kind === 'draft_email' || kind === 'summarize_file';
    steps.push(step(kind, args, details.length ? details : [{ key: 'detail', label: 'Details', value: JSON.stringify(args) }], usesFile ? confidential : null));
  }
  return steps;
}

async function cloudToolCalls(ctx: PlanContext): Promise<{ name: string; args: Record<string, unknown> }[] | null> {
  if (ctx.allowCloudPlanner === false) return null;
  try {
    const { getFirebaseApp, getFirebaseConfig } = await import('../firebase/app');
    const app = await getFirebaseApp();
    const cfg = getFirebaseConfig();
    if (!app || !cfg) return null;
    const [aiMod, { actionFunctionDeclarations }] = await Promise.all([
      import('firebase/ai'),
      import('./tools'),
    ]);
    const fb = aiMod.getAI(app, { backend: new aiMod.GoogleAIBackend() });
    const model = aiMod.getGenerativeModel(fb, {
      mode: aiMod.InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: {
        model: cfg.cloudModel,
        tools: [{ functionDeclarations: actionFunctionDeclarations() }],
        toolConfig: { functionCallingConfig: { mode: aiMod.FunctionCallingMode.AUTO } },
        generationConfig: { maxOutputTokens: 1024 },
      },
    });
    const publicExcerpts: string[] = [];
    // Only names of confidential files go to the cloud planner, never their contents.
    const context = plannerSafeContext({
      question: ctx.question,
      fileNames: ctx.documents.map((d) => d.name),
      confidentialNames: ctx.documents.filter((d) => d.sensitivity === 'confidential').map((d) => d.name),
      publicExcerpts,
    });
    const prompt = [
      'You are Plugdin, an enterprise assistant that proposes actions. Return function calls for the request.',
      'Do not claim the actions have already run. Never send email — only draft.',
      'If a file is Confidential, refer to it by name only and do not invent its contents.',
      context,
    ].join('\n');
    const { response } = await model.generateContent(prompt);
    const calls = response.functionCalls() ?? [];
    return calls.map((c) => ({ name: c.name, args: (c.args ?? {}) as Record<string, unknown> }));
  } catch {
    return null;
  }
}

const IMPORTANT_KINDS: ActionKind[] = [
  'create_calendar_event',
  'draft_email',
  'append_sheet_row',
  'create_sheet',
  'create_task',
];

function coversImportant(steps: ActionStep[], question: string): boolean {
  const needed = detectActionKinds(question).filter((k) => IMPORTANT_KINDS.includes(k));
  if (needed.length === 0) return steps.length > 0;
  const have = new Set(steps.map((s) => s.kind));
  return needed.every((k) => have.has(k));
}

export async function planActions(ctx: PlanContext): Promise<ActionPlan | null> {
  if (!looksLikeAction(ctx.question) && ctx.allowCloudPlanner === false) return null;

  const heuristic = heuristicSteps(ctx);
  let planner: ActionPlan['planner'] = 'heuristic';
  let steps: ActionStep[] = heuristic;

  if (ctx.allowCloudPlanner !== false) {
    const calls = await cloudToolCalls(ctx);
    if (calls && calls.length > 0) {
      const cloudSteps = stepsFromFunctionCalls(calls, ctx);
      if (coversImportant(cloudSteps, ctx.question)) {
        steps = cloudSteps;
        planner = 'cloud_tools';
      } else if (heuristic.length > 0) {
        // Model sometimes proposes a weak single tool (e.g. only Drive search)
        // when the request clearly needs a calendar event and an email draft.
        steps = heuristic;
        planner = 'heuristic';
      }
    }
  }
  if (steps.length === 0) return null;

  const n = steps.length;
  const summary =
    n === 1
      ? `I can ${steps[0].title.toLowerCase()}. Review the details and approve it before anything is sent.`
      : `I can carry out ${n} actions for this. Review each one and approve it before anything is sent.`;

  return {
    id: nextId('plan'),
    question: ctx.question,
    summary,
    planner,
    steps,
    results: [],
    createdAt: new Date().toISOString(),
  };
}

export function applyStepEdits(step: ActionStep, edits: Record<string, string>): ActionStep {
  const args = { ...step.args, ...edits };
  const details = step.details.map((d) => (d.key in edits ? { ...d, value: edits[d.key] } : d));
  for (const [key, value] of Object.entries(edits)) {
    if (!details.some((d) => d.key === key)) {
      details.push({ key, label: key, value });
    }
  }
  return { ...step, args, details };
}
