import type { KnowledgeDocument } from '../../types';
import { ingestFile } from './ingest';
import { knowledgeBase } from './knowledgeBase';

/** Read files in the browser, store their text on this device, return document records for the UI. */
export async function addFiles(files: File[]): Promise<KnowledgeDocument[]> {
  const out: KnowledgeDocument[] = [];
  for (const file of files) {
    const { doc, chunks } = await ingestFile(file);
    await knowledgeBase.addDocument(doc, chunks);
    out.push(doc);
  }
  return out;
}
