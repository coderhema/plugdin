/** Thin Google REST helpers. All calls use the user's OAuth access token, never a CLI credential. */

export class GoogleApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string
  ) {
    super(message);
    this.name = 'GoogleApiError';
  }
}

async function googleFetch<T>(
  accessToken: string,
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
  const raw = await res.text();
  let data: unknown = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = { raw };
  }
  if (!res.ok) {
    const err = (data as { error?: { message?: string; status?: string; details?: { reason?: string }[] } })?.error;
    const reason =
      err?.details?.find((d) => d.reason)?.reason || err?.status || `HTTP_${res.status}`;
    const message = err?.message || `Google API request failed (${res.status}).`;
    if (/SERVICE_DISABLED|has not been used in project|API has not been enabled/i.test(`${reason} ${message}`)) {
      throw new GoogleApiError(
        `${message} Enable this API for the plugdin-ai project in Google Cloud Console, then try again.`,
        res.status,
        'SERVICE_DISABLED'
      );
    }
    throw new GoogleApiError(message, res.status, reason);
  }
  return data as T;
}

export interface CalendarEventInput {
  title: string;
  start: string;
  end: string;
  timeZone?: string;
  description?: string;
  location?: string;
  attendeeEmails?: string[];
}

export interface CreatedCalendarEvent {
  id: string;
  htmlLink: string;
  summary: string;
}

export async function createCalendarEvent(
  accessToken: string,
  input: CalendarEventInput
): Promise<CreatedCalendarEvent> {
  const timeZone = input.timeZone || 'Africa/Lagos';
  const body = {
    summary: input.title,
    description: input.description || undefined,
    location: input.location || undefined,
    start: { dateTime: input.start, timeZone },
    end: { dateTime: input.end, timeZone },
    attendees: (input.attendeeEmails ?? [])
      .filter((email) => /@/.test(email))
      .map((email) => ({ email })),
  };
  const created = await googleFetch<CreatedCalendarEvent>(
    accessToken,
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    { method: 'POST', body: JSON.stringify(body) }
  );
  return created;
}

export interface EmailDraftInput {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}

export interface CreatedDraft {
  id: string;
  webLink: string;
}

function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function rfc822({ to, cc, subject, body }: EmailDraftInput): string {
  const lines = [
    `To: ${to}`,
    cc ? `Cc: ${cc}` : null,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    body,
  ];
  return lines.filter((line) => line !== null).join('\r\n');
}

export async function createGmailDraft(
  accessToken: string,
  input: EmailDraftInput
): Promise<CreatedDraft> {
  const created = await googleFetch<{ id: string; message?: { id?: string } }>(
    accessToken,
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    { method: 'POST', body: JSON.stringify({ message: { raw: base64UrlEncode(rfc822(input)) } }) }
  );
  const messageId = created.message?.id ?? '';
  const webLink = messageId
    ? `https://mail.google.com/mail/u/0/#drafts?compose=${encodeURIComponent(messageId)}`
    : 'https://mail.google.com/mail/u/0/#drafts';
  return { id: created.id, webLink };
}

export interface CreatedSheet {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}

export async function createSpreadsheet(
  accessToken: string,
  title: string
): Promise<CreatedSheet> {
  const created = await googleFetch<CreatedSheet>(
    accessToken,
    'https://sheets.googleapis.com/v4/spreadsheets',
    { method: 'POST', body: JSON.stringify({ properties: { title } }) }
  );
  return created;
}

export async function appendSheetRow(
  accessToken: string,
  spreadsheetId: string,
  values: string[],
  range = 'Sheet1!A1'
): Promise<{ updatedRange: string; spreadsheetUrl: string }> {
  const result = await googleFetch<{ updates?: { updatedRange?: string } }>(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`,
    { method: 'POST', body: JSON.stringify({ values: [values] }) }
  );
  return {
    updatedRange: result.updates?.updatedRange ?? range,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
  };
}

export interface DriveFileHit {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export async function searchDriveFiles(
  accessToken: string,
  query: string,
  pageSize = 8
): Promise<DriveFileHit[]> {
  const escaped = query.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const q = `fullText contains '${escaped}' or name contains '${escaped}' and trashed = false`;
  const result = await googleFetch<{ files?: DriveFileHit[] }>(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?pageSize=${pageSize}&fields=${encodeURIComponent('files(id,name,mimeType,webViewLink,modifiedTime)')}&q=${encodeURIComponent(q)}`
  );
  return result.files ?? [];
}

export async function readDriveFileText(
  accessToken: string,
  fileId: string,
  mimeType?: string
): Promise<{ text: string; name: string; webViewLink?: string }> {
  const meta = await googleFetch<{ name: string; mimeType: string; webViewLink?: string }>(
    accessToken,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=name,mimeType,webViewLink`
  );
  const googleDoc = (mimeType || meta.mimeType || '').startsWith('application/vnd.google-apps.');
  if (googleDoc) {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent('text/plain')}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!res.ok) {
      throw new GoogleApiError(`Could not export this Drive file (${res.status}).`, res.status, 'EXPORT_FAILED');
    }
    const text = (await res.text()).slice(0, 20_000);
    return { text, name: meta.name, webViewLink: meta.webViewLink };
  }
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) {
    throw new GoogleApiError(`Could not read this Drive file (${res.status}).`, res.status, 'READ_FAILED');
  }
  const text = (await res.text()).slice(0, 20_000);
  return { text, name: meta.name, webViewLink: meta.webViewLink };
}
