import type { Policy } from '../services/ai/types';
import type { ActivityEntry, AssistantProfile, TeamMember } from '../types';

export const DEFAULT_POLICY: Policy = {
  mode: 'device_first',
  cloudAbovePages: 25,
  cloudAboveDocs: 2,
  neverCloudConfidential: true,
  askBeforeCloud: true,
};

export const INITIAL_ASSISTANT: AssistantProfile = {
  name: 'Ada',
  companyName: 'Okafor Freight',
  location: 'Lagos',
  staffCount: 14,
  jobLine: 'Answers dispatch, customs, and rate-card questions from Okafor Freight files.',
  tone: 'plain',
  alwaysDo: [
    'Quote prices in Nigerian Naira (₦) and include minimum consignment fees.',
    'Cite the exact file name and page or row number.',
  ],
  neverDo: [
    'Guess a port fee or customs deadline that is not in the uploaded files.',
    'Share Confidential contract figures outside on-device sessions.',
  ],
  unknownReply:
    'I do not have that in Okafor Freight’s files yet. Upload the current rate sheet or circular in Knowledge, or check with Dispatch.',
};

export const INITIAL_TEAM: TeamMember[] = [
  {
    id: 'tm-1',
    name: 'Chidi Okafor',
    email: 'chidi@okaforfreight.ng',
    role: 'Owner',
    department: 'Managing Director',
    addedAt: '2026-04-12T08:30:00Z',
  },
  {
    id: 'tm-2',
    name: 'Amaka Eze',
    email: 'amaka@okaforfreight.ng',
    role: 'Editor',
    department: 'Apapa Customs Desk',
    addedAt: '2026-04-14T10:15:00Z',
  },
  {
    id: 'tm-3',
    name: 'Tunde Balogun',
    email: 'tunde@okaforfreight.ng',
    role: 'Editor',
    department: 'Fleet & Dispatch',
    addedAt: '2026-05-03T12:00:00Z',
  },
  {
    id: 'tm-4',
    name: 'Ngozi Nwosu',
    email: 'ngozi@okaforfreight.ng',
    role: 'Asker',
    department: 'Client Accounts',
    addedAt: '2026-06-20T09:45:00Z',
  },
  {
    id: 'tm-5',
    name: 'Ibrahim Musa',
    email: 'ibrahim@okaforfreight.ng',
    role: 'Asker',
    department: 'Abuja Line Operations',
    addedAt: '2026-07-11T15:20:00Z',
  },
];

export const INITIAL_ACTIVITY: ActivityEntry[] = [
  {
    id: 'act-1',
    actor: 'Ngozi Nwosu',
    timestamp: '2026-11-27T16:48:00Z',
    origin: 'on_device',
    documentsUsed: ['Lagos_Abuja_Rate_Card_2026.xlsx'],
    questionPreview: 'What is our price per kg to Abuja?',
    privateMode: false,
  },
  {
    id: 'act-2',
    actor: 'Chidi Okafor',
    timestamp: '2026-11-27T15:12:00Z',
    origin: 'on_device',
    documentsUsed: ['Northern_Corridor_Master_Haulage_Agreement_2026.pdf'],
    questionPreview: null,
    privateMode: true,
  },
  {
    id: 'act-3',
    actor: 'Tunde Balogun',
    timestamp: '2026-11-27T11:34:00Z',
    origin: 'cloud',
    documentsUsed: [
      'Lagos_Abuja_Rate_Card_2026.xlsx',
      'Okafor_Driver_Operations_Handbook.pdf',
      'West_Africa_Corridor_Freight_Performance_2025.pdf',
    ],
    questionPreview: 'Compare our Abuja rates, driver overtime rules, and 2025 corridor report',
    privateMode: false,
  },
  {
    id: 'act-4',
    actor: 'Amaka Eze',
    timestamp: '2026-11-26T17:05:00Z',
    origin: 'on_device',
    documentsUsed: ['Apapa_Port_Customs_Clearance_Checklist.pdf'],
    questionPreview: 'What is on our customs checklist for Apapa?',
    privateMode: false,
  },
];
