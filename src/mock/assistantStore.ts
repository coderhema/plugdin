import type { Policy } from '../services/ai/types';
import { DEFAULT_POLICY } from './team';
import type { AssistantProfile } from '../types';
import { INITIAL_ASSISTANT } from './team';

let liveAssistant: AssistantProfile = INITIAL_ASSISTANT;
let liveOfflineFlag = false;

export function getLiveAssistant(): AssistantProfile {
  return liveAssistant;
}

export function setLiveAssistant(next: AssistantProfile): void {
  liveAssistant = next;
}

export function getLiveOffline(): boolean {
  return liveOfflineFlag;
}

export function setLiveOffline(offline: boolean): void {
  liveOfflineFlag = offline;
}

let livePolicy: Policy = DEFAULT_POLICY;

export function getLivePolicy(): Policy {
  return livePolicy;
}

export function setLivePolicy(next: Policy): void {
  livePolicy = next;
}
