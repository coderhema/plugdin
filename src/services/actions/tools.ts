import { Schema, type FunctionDeclaration } from 'firebase/ai';

/** Function declarations for Firebase AI Logic cloud tool-calling. On-device models cannot use tools. */
export function actionFunctionDeclarations(): FunctionDeclaration[] {
  return [
    {
      name: 'create_calendar_event',
      description: 'Create a calendar event. Do not claim it has been created until the user approves.',
      parameters: Schema.object({
        description: 'Event details',
        properties: {
          title: Schema.string({ description: 'Event title' }),
          start: Schema.string({ description: 'Start time as ISO 8601 with offset, Africa/Lagos if unspecified' }),
          end: Schema.string({ description: 'End time as ISO 8601 with offset. Default one hour after start.' }),
          location: Schema.string({ description: 'Optional location' }),
          description: Schema.string({ description: 'Optional description or agenda' }),
          attendees: Schema.string({ description: 'Comma-separated attendee emails or team names' }),
        },
        optionalProperties: ['end', 'location', 'description', 'attendees'],
      }),
    },
    {
      name: 'draft_email',
      description: 'Create a Gmail draft. Never send the email.',
      parameters: Schema.object({
        description: 'Draft details',
        properties: {
          to: Schema.string({ description: 'Recipients, comma-separated emails or a team name' }),
          cc: Schema.string({ description: 'Optional CC' }),
          subject: Schema.string({ description: 'Subject line' }),
          body: Schema.string({
            description:
              'Draft body. If the user asked to use a file, summarise from the non-confidential context only.',
          }),
        },
        optionalProperties: ['cc'],
      }),
    },
    {
      name: 'append_sheet_row',
      description:
        'Append one row to a Google Sheet. If no spreadsheet id is known, leave it blank so a new sheet can be created after approval.',
      parameters: Schema.object({
        description: 'Row details',
        properties: {
          spreadsheetId: Schema.string({ description: 'Existing spreadsheet id, if known' }),
          spreadsheetTitle: Schema.string({ description: 'Title to use if a new sheet must be created' }),
          values: Schema.string({ description: 'Comma-separated cell values for the new row' }),
        },
        optionalProperties: ['spreadsheetId', 'spreadsheetTitle'],
      }),
    },
    {
      name: 'create_sheet',
      description: 'Create a new Google spreadsheet.',
      parameters: Schema.object({
        description: 'Sheet details',
        properties: {
          title: Schema.string({ description: 'Spreadsheet title' }),
        },
      }),
    },
    {
      name: 'search_drive',
      description: 'Search the user’s Google Drive (read only).',
      parameters: Schema.object({
        description: 'Search',
        properties: {
          query: Schema.string({ description: 'Search phrase' }),
        },
      }),
    },
    {
      name: 'read_drive_doc',
      description: 'Read a Google Drive file the user named (read only).',
      parameters: Schema.object({
        description: 'File to read',
        properties: {
          fileId: Schema.string({ description: 'Drive file id if known' }),
          name: Schema.string({ description: 'File name to look up' }),
        },
        optionalProperties: ['fileId'],
      }),
    },
    {
      name: 'create_task',
      description: 'Save a task on this device (not in Google).',
      parameters: Schema.object({
        description: 'Task',
        properties: {
          title: Schema.string({ description: 'Task title' }),
          due: Schema.string({ description: 'Optional due date or time' }),
          notes: Schema.string({ description: 'Optional notes' }),
        },
        optionalProperties: ['due', 'notes'],
      }),
    },
    {
      name: 'create_note',
      description: 'Save a note on this device (not in Google).',
      parameters: Schema.object({
        description: 'Note',
        properties: {
          title: Schema.string({ description: 'Note title' }),
          body: Schema.string({ description: 'Note body' }),
        },
        optionalProperties: ['title'],
      }),
    },
    {
      name: 'summarize_file',
      description: 'Summarise a file already on this device. Confidential files stay on the device.',
      parameters: Schema.object({
        description: 'File',
        properties: {
          fileName: Schema.string({ description: 'File name' }),
          focus: Schema.string({ description: 'What to focus on, e.g. the agenda' }),
        },
        optionalProperties: ['focus'],
      }),
    },
  ];
}
