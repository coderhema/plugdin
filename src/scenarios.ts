import type { Policy } from './services/ai/types';
import type { ScenarioId, ToneOption } from './types';

export type { ScenarioId };

export interface ScenarioStarter {
  title: string;
  subtitle: string;
  /** Short label shown in the mobile chip grid. */
  chipLabel: string;
  prompt: string;
}

export interface WorkspaceStarter {
  label: string;
  route: string;
  question: string;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  blurb: string;
  headline: string;
  subhead: string;
  /** Used as the workspace / company label when the user does not provide one. */
  defaultWorkspaceName: string;
  defaultAssistantName: string;
  defaultPolicyMode: Policy['mode'];
  defaultTone: ToneOption;
  alwaysDo: string[];
  neverDo: string[];
  unknownReply: (workspaceName: string) => string;
  jobLine: (workspaceName: string) => string;
  roleLine: (assistantName: string, workspaceName: string) => string;
  /** One-line intro of what the assistant can do, used for greetings and small talk. */
  smallTalkIntro: (assistantName: string, workspaceName: string) => string;
  emptyTitle: (assistantName: string) => string;
  emptyBody: (assistantName: string, workspaceName: string, policySummary: string) => string;
  composerLabel: string;
  composerPlaceholder: string;
  followupPlaceholder: string;
  greetingReply: string;
  workspaceFieldLabel: string;
  workspaceFieldPlaceholder: string;
  assistantFieldLabel: string;
  setupChipAria: string;
  setupChips: ScenarioStarter[];
  workspaceStarters: WorkspaceStarter[];
  launchNeedWorkspaceName: boolean;
  filesHintEmpty: string;
  askLabel: (assistantName: string) => string;
  composerPlaceholderChat: (assistantName: string) => string;
}

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  business: {
    id: 'business',
    title: 'Business',
    blurb:
      'An enterprise assistant for your business: schedule meetings, draft email, update sheets, and answer from your files. Confidential documents stay on this device.',
    headline: 'Your team keeps asking where things are',
    subhead:
      'Plugdin answers from your own files. Name your business and your assistant, then add price lists, FAQs and policies.',
    defaultWorkspaceName: 'My business',
    defaultAssistantName: 'Ada',
    defaultPolicyMode: 'device_first',
    defaultTone: 'plain',
    alwaysDo: [
      'Answer staff and customer questions only from the uploaded business files.',
      'Keep Confidential documents on this device.',
    ],
    neverDo: [
      'Invent a price, policy or deadline that is not in the files.',
      'Send Confidential files to the cloud.',
    ],
    unknownReply: (workspaceName) =>
      `I do not have that in ${workspaceName}’s files yet. Drop the latest document in Files so I can read it.`,
    jobLine: (workspaceName) =>
      `Carries out approved actions for ${workspaceName} — calendar, email drafts, sheets and Drive — and answers from your files, showing whether each reply ran on this device or in the cloud.`,
    roleLine: (assistantName, workspaceName) =>
      `You are ${assistantName}, the assistant for ${workspaceName}.`,
    smallTalkIntro: (assistantName, workspaceName) =>
      `I’m ${assistantName}, the assistant for ${workspaceName}. I can schedule meetings, draft email, update a sheet, search Drive, or answer from your files. Confidential ones stay on this device. What do you need?`,
    emptyTitle: (assistantName) => `Ask ${assistantName} to do something`,
    emptyBody: (assistantName, workspaceName, policySummary) =>
      `${assistantName} can schedule a meeting, draft an email, update a sheet or search Drive for ${workspaceName} — every write waits for your approval. ${assistantName} also answers from your files. ${policySummary}.`,
    composerLabel: 'Describe your business and assistant name',
    composerPlaceholder:
      'e.g. We are Kola Bakery in Lagos, call our assistant Tola, and help with wholesale prices…',
    followupPlaceholder: 'Add your business name, rename your assistant, or drop files…',
    greetingReply:
      'Hi. Tell me your business name and what to call your assistant. You can drop files in the box below.',
    workspaceFieldLabel: 'Business name',
    workspaceFieldPlaceholder: 'e.g. Kola Bakery',
    assistantFieldLabel: 'Assistant name',
    setupChipAria: 'Quick business setup examples',
    setupChips: [
      {
        title: 'A shop or cafe',
        subtitle: 'Prices, hours and stock',
        chipLabel: 'Shop or cafe',
        prompt:
          'We run Kola Bakery in Lagos. Name our assistant Tola to answer wholesale prices, opening hours and daily stock questions.',
      },
      {
        title: 'A clinic or practice',
        subtitle: 'Guides, kept on this device',
        chipLabel: 'Clinic',
        prompt:
          'We are Mainland Clinic in Abuja. Call our assistant Zara and keep patient records strictly on this device.',
      },
      {
        title: 'An office or chambers',
        subtitle: 'Policies and contracts',
        chipLabel: 'Office',
        prompt:
          'Set up Balogun Chambers with assistant Kemi for contract and policy questions, strictly device only.',
      },
      {
        title: 'A logistics team',
        subtitle: 'Rates and checklists',
        chipLabel: 'Logistics',
        prompt:
          'Set up a Lagos logistics desk with assistant Ada to answer rate-card and customs checklist questions.',
      },
    ],
    workspaceStarters: [
      { label: 'Schedule Friday standup', route: 'Action · Calendar', question: 'Schedule a meeting with the Lagos team Friday 10am and email them the agenda from the policy file.' },
      { label: 'Draft a team email', route: 'Action · Gmail draft', question: 'Draft an email to the team with a short agenda for Friday’s standup.' },
      { label: 'Log today’s figures', route: 'Action · Sheets', question: 'Log today’s sales figures 12, 8, 3 in a new spreadsheet called Weekly figures.' },
      { label: 'Find a file in Drive', route: 'Action · Drive', question: 'Search Drive for the latest policy document.' },
    ],
    launchNeedWorkspaceName: true,
    filesHintEmpty: 'No files yet — drop price lists, FAQs or policies anytime',
    askLabel: (assistantName) => `Ask ${assistantName} about your files`,
    composerPlaceholderChat: (assistantName) =>
      `Message ${assistantName} or type @ to mention a file…`,
  },
  personal: {
    id: 'personal',
    title: 'Personal',
    blurb:
      'A private assistant for your notes: set reminders, draft messages, keep tasks, and get answers on this device when it can run the model.',
    headline: 'Your notes, on this device',
    subhead:
      'Plugdin reads files you add in this browser. Name your assistant, and mark anything sensitive as Confidential so it never goes to the cloud.',
    defaultWorkspaceName: 'My files',
    defaultAssistantName: 'Ada',
    defaultPolicyMode: 'device_first',
    defaultTone: 'warm',
    alwaysDo: [
      'Treat these files as the user’s own private notes and documents.',
      'Keep Confidential notes on this device.',
    ],
    neverDo: [
      'Invent a date, name or fact that is not in the notes.',
      'Send Confidential notes to the cloud.',
    ],
    unknownReply: (workspaceName) =>
      `I do not have that in ${workspaceName} yet. Drop the note or document in Files so I can read it.`,
    jobLine: (workspaceName) =>
      `Carries out approved actions for ${workspaceName} and answers from your own notes and documents, preferring this device, and never sending Confidential files to the cloud.`,
    roleLine: (assistantName, workspaceName) =>
      `You are ${assistantName}, a private assistant for the notes and documents in ${workspaceName}.`,
    smallTalkIntro: (assistantName, workspaceName) =>
      `I’m ${assistantName}. I can schedule a reminder, draft a message, save a task, or look things up from your notes in ${workspaceName}, on this device when I can. What do you need?`,
    emptyTitle: (assistantName) => `Ask ${assistantName} to help`,
    emptyBody: (assistantName, workspaceName, policySummary) =>
      `${assistantName} can set a reminder, draft a message or save a task, and also reads ${workspaceName} on this device. Every write waits for your approval. ${policySummary}.`,
    composerLabel: 'Describe these files and what to call your assistant',
    composerPlaceholder:
      'e.g. These are my study notes. Call my assistant Sam and keep answers on this device.',
    followupPlaceholder: 'Add a name for these files, rename your assistant, or drop documents…',
    greetingReply:
      'Hi. Tell me what these files are, and what to call your assistant. You can drop notes or documents in the box below.',
    workspaceFieldLabel: 'What to call these files',
    workspaceFieldPlaceholder: 'e.g. Study notes',
    assistantFieldLabel: 'Assistant name',
    setupChipAria: 'Quick personal setup examples',
    setupChips: [
      {
        title: 'Study notes',
        subtitle: 'Lectures and readings',
        chipLabel: 'Study notes',
        prompt:
          'These are my study notes and lecture slides. Call my assistant Sam and keep answers on this device.',
      },
      {
        title: 'Household papers',
        subtitle: 'Bills and receipts',
        chipLabel: 'Household',
        prompt:
          'These are my household bills and receipts. Name my assistant Tola to help me find dates and amounts.',
      },
      {
        title: 'Journal and plans',
        subtitle: 'Private, on this device',
        chipLabel: 'Journal',
        prompt:
          'These are my journal and personal plans. Call my assistant Kemi and keep everything strictly on this device.',
      },
      {
        title: 'Work notes, just for me',
        subtitle: 'Your copies, not a team',
        chipLabel: 'Work notes',
        prompt:
          'These are my personal work notes. Call my assistant Ada to help me find what I wrote.',
      },
    ],
    workspaceStarters: [
      { label: 'Remind me Friday 10am', route: 'Action · Calendar', question: 'Schedule a reminder on Friday at 10am called Review my notes.' },
      { label: 'Draft a message', route: 'Action · Gmail draft', question: 'Draft an email to myself summarising what I need to do next.' },
      { label: 'Add a task', route: 'Action · This device', question: 'Add a task to review my notes this weekend.' },
      { label: 'Find a file in Drive', route: 'Action · Drive', question: 'Search Drive for my latest notes.' },
    ],
    launchNeedWorkspaceName: false,
    filesHintEmpty: 'No files yet — drop your notes or documents anytime',
    askLabel: (assistantName) => `Ask ${assistantName} about your notes`,
    composerPlaceholderChat: (assistantName) =>
      `Message ${assistantName} or type @ to mention a note…`,
  },
};

export function isScenarioId(value: unknown): value is ScenarioId {
  return value === 'business' || value === 'personal';
}
