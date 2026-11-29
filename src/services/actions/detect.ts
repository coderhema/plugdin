import type { ActionKind } from './types';

const EMAIL_RE =
  /\b((?:draft|compose|write)\s+(?:an?\s+)?(?:email|mail|message)|email\s+(?:them|the\s+team|staff|everyone|him|her)|send\s+(?:them\s+)?(?:an?\s+)?(?:email|agenda)|mail\s+the\s+agenda)\b/i;
const CALENDAR_RE =
  /\b((?:schedule|book|set\s+up|set-up|create|put)\s+(?:a\s+|an\s+)?(?:meeting|call|event|appointment|standup|stand-up|reminder)|add.{0,20}(?:to\s+)?(?:my\s+)?calendar|meeting\s+with)\b/i;
const SHEET_CREATE_RE = /\b((?:create|make|start)\s+(?:a\s+)?(?:new\s+)?(?:sheet|spreadsheet|workbook))\b/i;
const SHEET_APPEND_RE =
  /\b((?:log|append|add|record|write)\s+.{0,80}\b(?:sheet|spreadsheet|row|sales|figures|kpi)|append\s+a\s+row)\b/i;
const DRIVE_SEARCH_RE =
  /\b((?:find|search|look\s+(?:up|for)|locate)\s+.{0,40}\b(?:in\s+)?(?:google\s+)?drive|search\s+drive)\b/i;
const DRIVE_READ_RE = /\b((?:open|read|get|fetch)\s+.{0,40}\b(?:from\s+)?(?:google\s+)?drive|read\s+a\s+drive\s+file)\b/i;
const TASK_RE = /\b((?:add|create|make|set)\s+(?:a\s+)?(?:task|to-?do|reminder)|remind\s+me)\b/i;
const NOTE_RE = /\b((?:note\s+this|save\s+a\s+note|jot\s+down|write\s+a\s+note|make\s+a\s+note))\b/i;
const SUMMARIZE_RE = /\bsummar(?:ise|ize)\b/i;

const QA_TRAP =
  /\b(what\s+is|what's|whats|where\s+is|how\s+does|tell\s+me\s+about|which\s+of)\b.{0,40}\b(policy|email|calendar|hours|price|rate)\b/i;

export function looksLikeAction(question: string): boolean {
  const q = question.trim();
  if (q.length < 6) return false;
  if (QA_TRAP.test(q) && !CALENDAR_RE.test(q) && !EMAIL_RE.test(q) && !SHEET_APPEND_RE.test(q) && !TASK_RE.test(q)) {
    return false;
  }
  return detectActionKinds(q).length > 0;
}

export function detectActionKinds(question: string): ActionKind[] {
  const q = question.trim();
  const kinds: ActionKind[] = [];
  const add = (kind: ActionKind) => {
    if (!kinds.includes(kind)) kinds.push(kind);
  };
  if (CALENDAR_RE.test(q)) add('create_calendar_event');
  if (EMAIL_RE.test(q)) add('draft_email');
  if (SHEET_CREATE_RE.test(q)) add('create_sheet');
  if (SHEET_APPEND_RE.test(q)) add('append_sheet_row');
  if (DRIVE_SEARCH_RE.test(q)) add('search_drive');
  if (DRIVE_READ_RE.test(q)) add('read_drive_doc');
  if (TASK_RE.test(q)) add('create_task');
  if (NOTE_RE.test(q)) add('create_note');
  if (SUMMARIZE_RE.test(q) && (EMAIL_RE.test(q) || /\bfrom\b.{0,40}\.(pdf|docx?|txt|md|csv)\b/i.test(q))) {
    add('summarize_file');
  }
  return kinds;
}
