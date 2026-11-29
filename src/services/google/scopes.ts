/** Incremental Google OAuth scopes requested when the user clicks Connect Google. */
export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

export type GoogleScope = (typeof GOOGLE_SCOPES)[number];

export const SCOPE_LABELS: Record<GoogleScope, string> = {
  'https://www.googleapis.com/auth/calendar.events': 'Calendar events',
  'https://www.googleapis.com/auth/gmail.compose': 'Gmail drafts',
  'https://www.googleapis.com/auth/spreadsheets': 'Spreadsheets',
  'https://www.googleapis.com/auth/drive.readonly': 'Drive (read)',
};
