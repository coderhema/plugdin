export type ActionKind =
  | 'create_calendar_event'
  | 'draft_email'
  | 'append_sheet_row'
  | 'create_sheet'
  | 'search_drive'
  | 'read_drive_doc'
  | 'create_task'
  | 'create_note'
  | 'summarize_file';

export type ActionStatus = 'pending' | 'cancelled' | 'running' | 'done' | 'error';

export type ActionPlanner = 'cloud_tools' | 'heuristic';

export interface ConfidentialRef {
  docId: string;
  docName: string;
}

export interface ActionStep {
  id: string;
  kind: ActionKind;
  /** Short label, e.g. "Create calendar event". */
  title: string;
  /** Where it will run, e.g. "Google Calendar" or "This device". */
  where: string;
  /** Field labels shown on the confirm card, in display order. */
  details: { label: string; value: string; key: string }[];
  args: Record<string, string>;
  status: ActionStatus;
  requiresWrite: boolean;
  confidential: ConfidentialRef | null;
  includeRedacted: boolean;
}

export interface ActionLink {
  label: string;
  href: string;
}

export interface ActionResult {
  stepId: string;
  kind: ActionKind;
  ok: boolean;
  dryRun: boolean;
  summary: string;
  links: ActionLink[];
  error?: string;
  at: string;
}

export interface ActionPlan {
  id: string;
  question: string;
  summary: string;
  planner: ActionPlanner;
  steps: ActionStep[];
  results: ActionResult[];
  createdAt: string;
}

export interface ActionLogEntry {
  id: string;
  at: string;
  question: string;
  result: ActionResult;
  dryRun: boolean;
}

export const ACTION_WHERE: Record<ActionKind, string> = {
  create_calendar_event: 'Google Calendar',
  draft_email: 'Gmail (draft only)',
  append_sheet_row: 'Google Sheets',
  create_sheet: 'Google Sheets',
  search_drive: 'Google Drive',
  read_drive_doc: 'Google Drive',
  create_task: 'This device',
  create_note: 'This device',
  summarize_file: 'This device',
};

export const ACTION_TITLES: Record<ActionKind, string> = {
  create_calendar_event: 'Create calendar event',
  draft_email: 'Draft an email',
  append_sheet_row: 'Append a spreadsheet row',
  create_sheet: 'Create a spreadsheet',
  search_drive: 'Search Drive',
  read_drive_doc: 'Read a Drive file',
  create_task: 'Create a task',
  create_note: 'Save a note',
  summarize_file: 'Summarise a file',
};

export const WRITE_KINDS: ReadonlySet<ActionKind> = new Set([
  'create_calendar_event',
  'draft_email',
  'append_sheet_row',
  'create_sheet',
  'create_task',
  'create_note',
]);
