import type { KnowledgeDocument } from '../../types';
import { retrievePassages } from '../knowledge/retrieve';
import { redactExcerpt } from './redact';
import { ensureZonedIso, formatEventRange, formatFriendlyInstant, guessTimeZone } from './dates';
import type { ActionResult, ActionStep } from './types';

export interface ExecuteOptions {
  accessToken: string | null;
  dryRun: boolean;
  documents: Pick<KnowledgeDocument, 'id' | 'name' | 'sensitivity'>[];
  now?: Date;
}

const localStore: { tasks: { title: string; due: string; at: string }[]; notes: { title: string; body: string; at: string }[] } =
  { tasks: [], notes: [] };

export function getLocalActions() {
  return localStore;
}

export function resetLocalActions() {
  localStore.tasks = [];
  localStore.notes = [];
}

async function fileExcerpt(step: ActionStep, opts: ExecuteOptions): Promise<string> {
  const fileId = step.args.fileId || step.confidential?.docId || '';
  const fileName = step.args.fileName || step.confidential?.docName || '';
  const doc = opts.documents.find((d) => d.id === fileId || d.name === fileName);
  if (!doc) return step.args.body || '';
  const confidential = doc.sensitivity === 'confidential';
  if (confidential && !step.includeRedacted) {
    return '';
  }
  const passages = await retrievePassages(step.args.focus || step.args.subject || 'agenda key points', 4, new Set([doc.id]), {
    allowCloudEmbeddings: false,
  });
  const joined = passages.map((p) => p.text).join('\n\n') || '';
  if (confidential) return redactExcerpt(joined).text;
  return joined.slice(0, 2000);
}

function result(
  step: ActionStep,
  patch: Partial<ActionResult> & Pick<ActionResult, 'ok' | 'summary'>
): ActionResult {
  return {
    stepId: step.id,
    kind: step.kind,
    dryRun: false,
    links: [],
    at: new Date().toISOString(),
    ...patch,
  };
}

export async function executeStep(step: ActionStep, opts: ExecuteOptions): Promise<ActionResult> {
  if (step.status === 'cancelled') {
    return result(step, { ok: false, summary: 'Cancelled.', error: 'cancelled' });
  }
  if (step.confidential && !step.includeRedacted && (step.kind === 'draft_email' || step.kind === 'summarize_file')) {
    // summarize_file can still run locally without sending anything
    if (step.kind === 'draft_email' && !opts.dryRun) {
      return result(step, {
        ok: false,
        summary: `This draft would use Confidential file “${step.confidential.docName}”. Tick “Include a redacted excerpt” to continue, or edit the body yourself.`,
        error: 'confidential_needs_approval',
      });
    }
  }

  const dryRun = opts.dryRun || !opts.accessToken;
  const runLive = !dryRun && Boolean(opts.accessToken);
  const token = opts.accessToken || '';

  try {
    if (step.kind === 'create_calendar_event') {
      const title = step.args.title || 'Meeting';
      const timeZone = step.args.timeZone || guessTimeZone();
      const start = step.args.start ? ensureZonedIso(step.args.start, timeZone) : '';
      const end = step.args.end ? ensureZonedIso(step.args.end, timeZone) : start;
      if (!start) {
        return result(step, { ok: false, summary: 'Set a start time before approving.', error: 'missing_start', dryRun });
      }
      const when = formatEventRange(start, end, timeZone, opts.now);
      if (!runLive) {
        return result(step, {
          ok: true,
          dryRun: true,
          summary: `Preview, not sent. Would create “${title}” on Google Calendar for ${when}.`,
          links: [{ label: 'Google Calendar', href: 'https://calendar.google.com/' }],
        });
      }
      const api = await import('../google/api');
      const created = await api.createCalendarEvent(token, {
        title,
        start,
        end,
        timeZone,
        description: step.args.description,
        location: step.args.location,
        attendeeEmails: (step.args.attendees || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      return result(step, {
        ok: true,
        summary: `Created “${created.summary || title}” on Google Calendar.`,
        links: created.htmlLink ? [{ label: 'Open event', href: created.htmlLink }] : [],
      });
    }

    if (step.kind === 'draft_email') {
      let body = step.args.body || '';
      if (step.args.fileId || step.args.fileName) {
        const excerpt = await fileExcerpt(step, opts);
        if (excerpt) {
          body = [body, '', excerpt].filter(Boolean).join('\n').trim();
        }
      }
      const to = step.args.to || '';
      const subject = step.args.subject || 'Draft';
      if (!to) {
        return result(step, { ok: false, summary: 'Add a recipient before approving.', error: 'missing_to', dryRun });
      }
      if (!runLive) {
        return result(step, {
          ok: true,
          dryRun: true,
          summary: `Preview, not sent. Would create a Gmail draft to ${to} with subject “${subject}”. Emails are never sent automatically.`,
          links: [{ label: 'Gmail drafts', href: 'https://mail.google.com/mail/u/0/#drafts' }],
        });
      }
      const api = await import('../google/api');
      const created = await api.createGmailDraft(token, { to, cc: step.args.cc, subject, body });
      return result(step, {
        ok: true,
        summary: `Draft created in Gmail for ${to}. It has not been sent.`,
        links: [{ label: 'Open draft', href: created.webLink }],
      });
    }

    if (step.kind === 'create_sheet') {
      const title = step.args.title || 'Plugdin sheet';
      if (!runLive) {
        return result(step, {
          ok: true,
          dryRun: true,
          summary: `Preview, not sent. Would create a Google Sheet titled “${title}”.`,
          links: [{ label: 'Google Sheets', href: 'https://sheets.google.com/' }],
        });
      }
      const api = await import('../google/api');
      const created = await api.createSpreadsheet(token, title);
      return result(step, {
        ok: true,
        summary: `Created spreadsheet “${created.title || title}”.`,
        links: created.spreadsheetUrl ? [{ label: 'Open sheet', href: created.spreadsheetUrl }] : [],
      });
    }

    if (step.kind === 'append_sheet_row') {
      const values = (step.args.values || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (values.length === 0) {
        return result(step, { ok: false, summary: 'Add at least one cell value.', error: 'missing_values', dryRun });
      }
      if (!runLive) {
        return result(step, {
          ok: true,
          dryRun: true,
          summary: `Preview, not sent. Would append ${values.length} ${values.length === 1 ? 'value' : 'values'} to ${step.args.spreadsheetId ? 'the chosen sheet' : `a new sheet “${step.args.spreadsheetTitle || 'Plugdin log'}”`}.`,
          links: [{ label: 'Google Sheets', href: 'https://sheets.google.com/' }],
        });
      }
      const api = await import('../google/api');
      let spreadsheetId = step.args.spreadsheetId;
      let url = spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}` : '';
      if (!spreadsheetId) {
        const created = await api.createSpreadsheet(token, step.args.spreadsheetTitle || 'Plugdin log');
        spreadsheetId = created.spreadsheetId;
        url = created.spreadsheetUrl;
      }
      const appended = await api.appendSheetRow(token, spreadsheetId, values);
      return result(step, {
        ok: true,
        summary: `Appended a row to the spreadsheet (${appended.updatedRange}).`,
        links: [{ label: 'Open sheet', href: appended.spreadsheetUrl || url }],
      });
    }

    if (step.kind === 'search_drive') {
      const query = step.args.query || '';
      if (!query) {
        return result(step, { ok: false, summary: 'Add a search phrase.', error: 'missing_query', dryRun });
      }
      if (!runLive) {
        return result(step, {
          ok: true,
          dryRun: true,
          summary: `Preview, not sent. Would search Google Drive for “${query}”.`,
          links: [
            {
              label: 'Drive search',
              href: `https://drive.google.com/drive/search?q=${encodeURIComponent(query)}`,
            },
          ],
        });
      }
      const api = await import('../google/api');
      const files = await api.searchDriveFiles(token, query);
      if (files.length === 0) {
        return result(step, { ok: true, summary: `No Drive files matched “${query}”.` });
      }
      return result(step, {
        ok: true,
        summary: `Found ${files.length} file${files.length === 1 ? '' : 's'} in Drive for “${query}”.`,
        links: files.filter((f) => f.webViewLink).map((f) => ({ label: f.name, href: f.webViewLink as string })),
      });
    }

    if (step.kind === 'read_drive_doc') {
      if (!runLive) {
        return result(step, {
          ok: true,
          dryRun: true,
          summary: `Preview, not sent. Would read “${step.args.name || 'the file'}” from Google Drive.`,
          links: [{ label: 'Google Drive', href: 'https://drive.google.com/' }],
        });
      }
      const api = await import('../google/api');
      let fileId = step.args.fileId;
      if (!fileId && step.args.name) {
        const hits = await api.searchDriveFiles(token, step.args.name, 1);
        fileId = hits[0]?.id ?? '';
        if (hits[0]?.webViewLink) {
          // continue
        }
      }
      if (!fileId) {
        return result(step, { ok: false, summary: 'Could not find that file in Drive.', error: 'not_found' });
      }
      const read = await api.readDriveFileText(token, fileId);
      const preview = read.text.replace(/\s+/g, ' ').trim().slice(0, 400);
      return result(step, {
        ok: true,
        summary: `Read “${read.name}”. ${preview}${read.text.length > 400 ? '…' : ''}`,
        links: read.webViewLink ? [{ label: 'Open in Drive', href: read.webViewLink }] : [],
      });
    }

    if (step.kind === 'create_task') {
      const title = step.args.title || 'Task';
      const due = step.args.due
        ? ensureZonedIso(step.args.due, step.args.timeZone || guessTimeZone())
        : '';
      localStore.tasks.push({ title, due, at: new Date().toISOString() });
      const dueLabel = due ? ` Due ${formatFriendlyInstant(due, step.args.timeZone || guessTimeZone(), opts.now)}.` : '';
      return result(step, {
        ok: true,
        dryRun: false,
        summary: `Saved the task “${title}” on this device.${dueLabel}`,
      });
    }

    if (step.kind === 'create_note') {
      const body = step.args.body || '';
      localStore.notes.push({ title: step.args.title || 'Note', body, at: new Date().toISOString() });
      return result(step, {
        ok: true,
        dryRun: false,
        summary: 'Saved a note on this device.',
      });
    }

    if (step.kind === 'summarize_file') {
      const excerpt = await fileExcerpt({ ...step, includeRedacted: step.includeRedacted || !step.confidential }, opts);
      if (!excerpt) {
        return result(step, {
          ok: false,
          summary: step.confidential
            ? `“${step.confidential.docName}” is Confidential. Tick “Include a redacted excerpt” to summarise it on this device, or pick another file.`
            : 'I could not find that file on this device.',
          error: 'no_excerpt',
        });
      }
      const preview = excerpt.replace(/\s+/g, ' ').trim().slice(0, 600);
      return result(step, {
        ok: true,
        dryRun: false,
        summary: `From ${step.args.fileName || 'the file'} (on this device): ${preview}`,
      });
    }

    return result(step, { ok: false, summary: 'Unknown action.', error: 'unknown_kind', dryRun });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'The action failed.';
    return result(step, { ok: false, dryRun, summary: message, error: message });
  }
}
