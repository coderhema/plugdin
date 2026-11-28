import type { KnowledgeDocument } from '../types';
import { INITIAL_DOCUMENTS } from './documents';

let liveDocuments: KnowledgeDocument[] = INITIAL_DOCUMENTS;

export function getLiveDocuments(): KnowledgeDocument[] {
  return liveDocuments;
}

export function setLiveDocuments(docs: KnowledgeDocument[]): void {
  liveDocuments = docs;
}
