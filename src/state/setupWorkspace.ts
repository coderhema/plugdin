import { generateRandomAvatarSeed } from '../components/Avatar';
import { DEFAULT_POLICY, INITIAL_ACTIVITY, INITIAL_ASSISTANT, INITIAL_TEAM } from '../mock/team';
import { INITIAL_DOCUMENTS } from '../mock/documents';
import { SCENARIOS, type ScenarioId } from '../scenarios';
import type { Policy } from '../services/ai/types';
import type {
  ActivityEntry,
  AssistantProfile,
  BusinessSetupPayload,
  KnowledgeDocument,
  TeamMember,
} from '../types';

export interface PreparedWorkspace {
  assistant: AssistantProfile;
  policy: Policy;
  documents: KnowledgeDocument[];
  team: TeamMember[];
  activityLog: ActivityEntry[];
  usingSampleData: boolean;
  scenario: ScenarioId;
  toastMessage: string;
}

/** Pure setup mapper: no React, so tests can check defaults without the store. */
export function prepareWorkspace(payload: BusinessSetupPayload): PreparedWorkspace {
  const scenario: ScenarioId = payload.scenario ?? (payload.useSampleData ? 'business' : 'business');
  const spec = SCENARIOS[scenario];
  const usingSampleData = Boolean(payload.useSampleData);
  const cleanWorkspace =
    payload.companyName.trim() || (usingSampleData ? 'Okafor Freight' : spec.defaultWorkspaceName);
  const cleanAgent =
    payload.assistantName.trim() || (usingSampleData ? 'Ada' : spec.defaultAssistantName);
  const cleanLocation =
    payload.location.trim() || (usingSampleData ? 'Lagos' : '');
  const cleanJobLine = payload.jobLine.trim() || spec.jobLine(cleanWorkspace);

  const assistant: AssistantProfile = usingSampleData
    ? {
        ...INITIAL_ASSISTANT,
        name: cleanAgent,
        companyName: cleanWorkspace,
        location: cleanLocation,
        jobLine: cleanJobLine,
        scenario: 'business',
        avatarSeed: payload.avatarSeed || generateRandomAvatarSeed(cleanAgent),
      }
    : {
        name: cleanAgent,
        companyName: cleanWorkspace,
        location: cleanLocation,
        staffCount: 0,
        jobLine: cleanJobLine,
        tone: spec.defaultTone,
        alwaysDo: [...spec.alwaysDo],
        neverDo: [...spec.neverDo],
        unknownReply: spec.unknownReply(cleanWorkspace),
        scenario,
        avatarSeed: payload.avatarSeed || generateRandomAvatarSeed(cleanAgent),
      };

  const policy: Policy = {
    ...DEFAULT_POLICY,
    mode: payload.policyMode || spec.defaultPolicyMode,
  };

  const now = new Date().toISOString();
  const ownerName = payload.ownerName?.trim();

  if (usingSampleData) {
    return {
      assistant,
      policy,
      documents: [...payload.uploadedDocs, ...INITIAL_DOCUMENTS],
      team: INITIAL_TEAM,
      activityLog: INITIAL_ACTIVITY,
      usingSampleData: true,
      scenario: 'business',
      toastMessage: `${cleanWorkspace} is ready — start chatting with ${cleanAgent}.`,
    };
  }

  const team: TeamMember[] = [
    {
      id: 'tm-1',
      name: ownerName || (scenario === 'personal' ? 'You' : 'Owner'),
      email: '',
      role: 'Owner',
      department: cleanWorkspace,
      addedAt: now,
    },
  ];

  return {
    assistant,
    policy,
    documents: [...payload.uploadedDocs],
    team,
    activityLog: [],
    usingSampleData: false,
    scenario,
    toastMessage:
      scenario === 'personal'
        ? `${cleanWorkspace} is ready — start chatting with ${cleanAgent}.`
        : `${cleanWorkspace} is ready — start chatting with ${cleanAgent}.`,
  };
}
