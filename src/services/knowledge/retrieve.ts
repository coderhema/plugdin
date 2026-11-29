import { knowledgeBase } from './knowledgeBase';
import type { Passage } from './types';

/**
 * Firebase AI Logic's web SDK (firebase/ai) currently exposes generateContent /
 * generateContentStream, not an embeddings method. When the SDK adds one
 * (for example getEmbeddingsModel or embedContent), we can call it here for
 * non-confidential files. Confidential text must never be sent off-device
 * for embedding; those queries always use the local BM25 index.
 */
export function firebaseEmbeddingsAvailable(ai?: object | null): boolean {
  if (!ai || typeof ai !== 'object') return false;
  const rec = ai as Record<string, unknown>;
  return typeof rec.getEmbeddingsModel === 'function' || typeof rec.embedContent === 'function';
}

export interface RetrieveOptions {
  /** False when the question scope includes Confidential files, or the user is offline / device-only. */
  allowCloudEmbeddings?: boolean;
}

/**
 * Top-k relevant chunks for a question. Uses local BM25 unless a Firebase AI Logic
 * embeddings API is present and the caller has allowed cloud embeddings.
 */
export async function retrievePassages(
  query: string,
  k: number,
  allowedDocIds?: ReadonlySet<string>,
  opts: RetrieveOptions = {}
): Promise<Passage[]> {
  if (opts.allowCloudEmbeddings && firebaseEmbeddingsAvailable()) {
    // Reserved for a future Firebase AI Logic embeddings method. Do not call other providers.
  }
  return knowledgeBase.search(query, k, allowedDocIds);
}
