import { MockAiService } from './MockAiService';
import type { AiService } from './types';

// Swap this one line for FirebaseAiService (Firebase AI Logic, InferenceMode.PREFER_ON_DEVICE) later.
export function createAiService(): AiService {
  return new MockAiService();
}
