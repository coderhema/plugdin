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
      'Set up your business, its documents, FAQs and policies. Answer staff or customer questions. Confidential files stay on this device.',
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
      `Answers staff and customer questions from ${workspaceName}’s files, FAQs and policies, and shows whether each reply ran on this device or in the cloud.`,
    roleLine: (assistantName, workspaceName) =>
      `You are ${assistantName}, the assistant for ${workspaceName}.`,
    smallTalkIntro: (assistantName, workspaceName) =>
      `I’m ${assistantName}, the assistant for ${workspaceName}. I can answer staff or customer questions from your files, FAQs and policies — Confidential ones stay on this device. What do you need?`,
    emptyTitle: (assistantName) => `Ask ${assistantName} about your files`,
    emptyBody: (assistantName, workspaceName, policySummary) =>
      `${assistantName} reads ${workspaceName}’s files and shows where each answer came from. Type @ to pick one file. ${policySummary}.`,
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
      { label: 'Hours and location', route: 'From your files', question: 'What are our opening hours and where are we based?' },
      { label: 'Price or rate', route: 'From your files', question: 'What is our current price or rate for a standard order?' },
      { label: 'Return policy', route: 'From your files', question: 'What is our return or refund policy?' },
      { label: 'Staff policy', route: 'Confidential stays here', question: 'What does our staff policy say about leave?' },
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
      'Keep your own notes and documents, and get private answers on this device when it can run the model.',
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
      `Answers from your own notes and documents in ${workspaceName}, preferring this device, and never sending Confidential files to the cloud.`,
    roleLine: (assistantName, workspaceName) =>
      `You are ${assistantName}, a private assistant for the notes and documents in ${workspaceName}.`,
    smallTalkIntro: (assistantName, workspaceName) =>
      `I’m ${assistantName}. I can help from your notes and documents in ${workspaceName}, on this device when I can. What would you like to look up?`,
    emptyTitle: (assistantName) => `Ask ${assistantName} about your notes`,
    emptyBody: (assistantName, workspaceName, policySummary) =>
      `${assistantName} reads ${workspaceName} on this device and shows where each answer came from. Type @ to pick one file. ${policySummary}.`,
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
      { label: 'Summarise my notes', route: 'From your files', question: 'Summarise the key points in my notes.' },
      { label: 'Find a date', route: 'From your files', question: 'What dates or deadlines are in my documents?' },
      { label: 'What did I write?', route: 'From your files', question: 'What did I write about the most important topic in these notes?' },
      { label: 'Keep this private', route: 'On this device', question: 'Which of my files are marked Confidential and stay on this device?' },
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
