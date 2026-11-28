import type { KnowledgeDocument } from '../../types';
import type { Chunk } from './types';

const DB_NAME = 'plugdin-knowledge';
const DB_VERSION = 1;

export interface StoredDoc extends KnowledgeDocument {
  /** True for documents the user added. Sample documents are re-seeded from source and never stored. */
  userAdded: true;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('chunks')) {
        const store = db.createObjectStore('chunks', { keyPath: 'id' });
        store.createIndex('docId', 'docId');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function all<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDocument(doc: KnowledgeDocument, chunks: Chunk[]): Promise<void> {
  const db = await open();
  const tx = db.transaction(['docs', 'chunks'], 'readwrite');
  tx.objectStore('docs').put({ ...doc, userAdded: true });
  const cs = tx.objectStore('chunks');
  for (const c of chunks) cs.put(c);
  await done(tx);
  db.close();
}

export async function updateDocumentMeta(doc: KnowledgeDocument): Promise<void> {
  const db = await open();
  const tx = db.transaction('docs', 'readwrite');
  tx.objectStore('docs').put({ ...doc, userAdded: true });
  await done(tx);
  db.close();
}

export async function deleteDocument(docId: string): Promise<void> {
  const db = await open();
  const tx = db.transaction(['docs', 'chunks'], 'readwrite');
  tx.objectStore('docs').delete(docId);
  const idx = tx.objectStore('chunks').index('docId');
  const req = idx.openKeyCursor(IDBKeyRange.only(docId));
  req.onsuccess = () => {
    const cursor = req.result;
    if (cursor) {
      tx.objectStore('chunks').delete(cursor.primaryKey);
      cursor.continue();
    }
  };
  await done(tx);
  db.close();
}

export async function loadAll(): Promise<{ docs: StoredDoc[]; chunks: Chunk[] }> {
  const db = await open();
  const [docs, chunks] = await Promise.all([all<StoredDoc>(db, 'docs'), all<Chunk>(db, 'chunks')]);
  db.close();
  return { docs, chunks };
}

export async function storageEstimate(): Promise<{ usedBytes: number; quotaBytes: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usedBytes: e.usage ?? 0, quotaBytes: e.quota ?? 0 };
}
