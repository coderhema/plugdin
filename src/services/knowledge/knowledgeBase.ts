import { INITIAL_DOCUMENTS } from '../../mock/documents';
import type { KnowledgeDocument } from '../../types';
import { SAMPLE_CORPUS } from '../../sample/okaforCorpus';
import { Bm25Index } from './bm25';
import * as db from './db';
import type { Chunk, Passage } from './types';

/**
 * Local knowledge base: chunks live in IndexedDB and a BM25 index is rebuilt in memory on load.
 * Nothing here touches the network. Sample-workspace text is seeded from source on every load.
 */
class KnowledgeBase {
  private index = new Bm25Index();
  private loaded: Promise<KnowledgeDocument[]> | null = null;
  private accountUid: string | null = null;

  /** Switch the IndexedDB namespace. Clears the in-memory index so the next load is for this uid. */
  useAccount(uid: string | null): void {
    if (this.accountUid === uid && this.loaded) return;
    this.accountUid = uid;
    this.index.clear();
    this.loaded = null;
  }

  /** Loads stored documents (and seeds sample text). Returns the user-added document metadata. */
  load(): Promise<KnowledgeDocument[]> {
    if (!this.loaded) {
      this.loaded = (async () => {
        this.index.clear();
        for (const [docId, parts] of Object.entries(SAMPLE_CORPUS)) {
          const meta = INITIAL_DOCUMENTS.find((d) => d.id === docId);
          if (!meta) continue;
          this.index.add(
            parts.map((p, i) => ({ id: `${docId}:s${i}`, docId, docName: meta.name, locator: p.locator, text: p.text }))
          );
        }
        try {
          const { docs, chunks } = await db.loadAll();
          this.index.add(chunks);
          return docs.map(({ userAdded: _u, ...rest }) => rest);
        } catch {
          return [];
        }
      })();
    }
    return this.loaded;
  }

  async addDocument(doc: KnowledgeDocument, chunks: Chunk[]): Promise<void> {
    await this.load();
    this.index.add(chunks);
    await db.saveDocument(doc, chunks);
  }

  async updateMeta(doc: KnowledgeDocument): Promise<void> {
    if (INITIAL_DOCUMENTS.some((d) => d.id === doc.id)) return;
    await db.updateDocumentMeta(doc);
  }

  async removeDocument(docId: string): Promise<void> {
    this.index.removeDoc(docId);
    if (!INITIAL_DOCUMENTS.some((d) => d.id === docId)) await db.deleteDocument(docId);
  }

  /** Re-adds a removed document (used by the Undo toast). */
  async restoreDocument(doc: KnowledgeDocument, chunks: Chunk[]): Promise<void> {
    if (INITIAL_DOCUMENTS.some((d) => d.id === doc.id)) {
      this.index.add(chunks);
      return;
    }
    await this.addDocument(doc, chunks);
  }

  chunksOf(docId: string): Chunk[] {
    return this.index.chunksOf(docId);
  }

  hasText(docId: string): boolean {
    return this.index.hasDoc(docId);
  }

  search(query: string, k: number, allowedDocIds?: ReadonlySet<string>): Passage[] {
    return this.index.search(query, k, allowedDocIds);
  }
}

export const knowledgeBase = new KnowledgeBase();
