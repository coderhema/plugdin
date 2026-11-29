import type { Origin, Policy, RouteDecision, Sensitivity, Source } from './services/ai/types';
import type { ActionPlan } from './services/actions/types';

export type DocType = 'PDF' | 'Sheet' | 'Doc' | 'CSV';
export type DocParseStatus = 'indexed' | 'indexing' | 'parse_failed';

export interface KnowledgeDocument {
  id: string;
  name: string;
  type: DocType;
  sizeBytes: number;
  pages: number;
  sensitivity: Sensitivity;
  lastIndexedAt: string;
  status: DocParseStatus;
  parseError?: string;
  keywords: string[];
  summary: string;
  /** True when real extracted text is stored on this device and searchable. */
  hasText?: boolean;
  chunkCount?: number;
}

export type ConnectionStatus = 'connected' | 'needs_attention' | 'not_connected' | 'preview';
export type ConnectorGlyph = 'file' | 'table' | 'folder' | 'envelope' | 'globe' | 'plug';

export interface ConnectionItem {
  id: string;
  name: string;
  glyph: ConnectorGlyph;
  reads: string;
  scope: string;
  status: ConnectionStatus;
  lastSyncAt: string | null;
  detailNote: string;
  isCustomToolLink?: boolean;
}

export interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  last4: string;
  createdAt: string;
  lastUsedAt: string | null;
  scopes: string[];
  revoked: boolean;
}

export type ToolHandlerType = 'knowledge' | 'webhook';

export interface CustomToolItem {
  id: string;
  name: string;
  description: string;
  inputSchema: string;
  handlerType: ToolHandlerType;
  webhookUrl?: string;
  sampleArgs: string;
}

export type TeamRole = 'Owner' | 'Editor' | 'Asker';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  department: string;
  addedAt: string;
}

export interface ActivityEntry {
  id: string;
  actor: string;
  timestamp: string;
  origin: Origin;
  documentsUsed: string[];
  questionPreview: string | null; // null when asked in Private mode
  privateMode: boolean;
}

export type ScenarioId = 'business' | 'personal';

export type ToneOption = 'plain' | 'formal' | 'warm';

export interface AssistantProfile {
  name: string;
  companyName: string;
  location: string;
  staffCount: number;
  jobLine: string;
  tone: ToneOption;
  alwaysDo: string[];
  neverDo: string[];
  unknownReply: string;
  avatarSeed?: string;
  /** Which use-case this workspace was set up for. Missing on older saved workspaces. */
  scenario?: ScenarioId;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  privateMode?: boolean;
  mentionedDocs?: { id: string; name: string; sensitivity: Sensitivity }[];
  decision?: RouteDecision;
  sources?: Source[];
  policySnapshot?: Policy;
  durationMs?: number;
  questionText?: string;
  streaming?: boolean;
  actionPlan?: ActionPlan;
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessageItem[];
  activeOrigin: Origin;
}

export interface BusinessSetupPayload {
  companyName: string;
  assistantName: string;
  location: string;
  jobLine: string;
  ownerName?: string;
  policyMode: Policy['mode'];
  uploadedDocs: KnowledgeDocument[];
  useSampleData: boolean;
  avatarSeed?: string;
  scenario?: ScenarioId;
}

export interface WizardDraft {
  name: string;
  jobLine: string;
  template: 'front_desk' | 'finance' | 'ops' | 'blank';
  enabledTools: Record<string, boolean>;
  uploadedDocs: {
    id: string;
    name: string;
    sizeLabel: string;
    pages: number;
    sensitivity: Sensitivity;
  }[];
  tone: ToneOption;
  alwaysDo: string[];
  neverDo: string[];
  unknownReply: string;
  invites: { id: string; email: string; role: TeamRole }[];
}
