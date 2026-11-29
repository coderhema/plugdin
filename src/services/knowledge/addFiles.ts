import type { KnowledgeDocument } from '../../types';
import { ingestFile } from './ingest';
import { knowledgeBase } from './knowledgeBase';

/** Read files in the browser, store their text on this device, return document records for the UI. */
export async function addFiles(files: File[], alreadyUsedBytes = 0): Promise<KnowledgeDocument[]> {
  const out: KnowledgeDocument[] = [];
  let used = alreadyUsedBytes;
  for (const file of files) {
    const { doc, chunks } = await ingestFile(file, used);
    await knowledgeBase.addDocument(doc, chunks);
    out.push(doc);
    if (doc.status === 'indexed') used += file.size;
  }
  return out;
}
