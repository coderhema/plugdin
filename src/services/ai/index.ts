import { HybridAiService } from './HybridAiService';
import { MockAiService } from './MockAiService';
import { queryFlag, readFirebaseConfig } from './config';
import { ExtractiveBackend } from './extractiveBackend';
import { FirebaseBackend } from './firebaseBackend';
import type { AiService } from './types';

/**
 * Which engine runs:
 * - Firebase config present (see .env.example)  -> HybridAiService + Firebase AI Logic (live)
 * - no config, or ?demo=1                        -> MockAiService (scripted sample data, no model)
 * - ?engine=extractive                           -> real retrieval + routing, quoted passages, no model (dev check)
 */
export function createAiService(): AiService {
  if (queryFlag('engine') === 'extractive') return new HybridAiService(new ExtractiveBackend(), 'extractive');
  const cfg = readFirebaseConfig();
  if (cfg && !queryFlag('demo')) return new HybridAiService(new FirebaseBackend(cfg), 'live');
  return new MockAiService();
}
