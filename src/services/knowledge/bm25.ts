import type { Chunk, Passage } from './types';
import { tokenize } from './text';

interface Entry {
  chunk: Chunk;
  tf: Map<string, number>;
  len: number;
}

const K1 = 1.4;
const B = 0.75;

/** In-memory BM25 index over chunks. Runs fully in the browser; no network, no model. */
export class Bm25Index {
  private entries = new Map<string, Entry>();
  private df = new Map<string, number>();
  private totalLen = 0;

  get size(): number {
    return this.entries.size;
  }

  add(chunks: Chunk[]): void {
    for (const chunk of chunks) {
      if (this.entries.has(chunk.id)) this.removeChunk(chunk.id);
      const tokens = tokenize(`${chunk.docName.replace(/[_.-]+/g, ' ')} ${chunk.text}`);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      this.entries.set(chunk.id, { chunk, tf, len: tokens.length });
      this.totalLen += tokens.length;
    }
  }

  private removeChunk(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    for (const t of e.tf.keys()) {
      const n = (this.df.get(t) ?? 1) - 1;
      if (n <= 0) this.df.delete(t);
      else this.df.set(t, n);
    }
    this.totalLen -= e.len;
    this.entries.delete(id);
  }

  removeDoc(docId: string): void {
    for (const [id, e] of [...this.entries]) {
      if (e.chunk.docId === docId) this.removeChunk(id);
    }
  }

  clear(): void {
    this.entries.clear();
    this.df.clear();
    this.totalLen = 0;
  }

  chunksOf(docId: string): Chunk[] {
    const out: Chunk[] = [];
    for (const e of this.entries.values()) if (e.chunk.docId === docId) out.push(e.chunk);
    return out;
  }

  hasDoc(docId: string): boolean {
    for (const e of this.entries.values()) if (e.chunk.docId === docId) return true;
    return false;
  }

  search(query: string, k: number, allowedDocIds?: ReadonlySet<string>): Passage[] {
    const qTokens = [...new Set(tokenize(query))];
    if (qTokens.length === 0 || this.entries.size === 0) return [];
    const n = this.entries.size;
    const avgLen = this.totalLen / n || 1;
    const scored: Passage[] = [];
    for (const e of this.entries.values()) {
      if (allowedDocIds && !allowedDocIds.has(e.chunk.docId)) continue;
      let score = 0;
      for (const t of qTokens) {
        const f = e.tf.get(t);
        if (!f) continue;
        const df = this.df.get(t) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * e.len) / avgLen)));
      }
      if (score > 0) scored.push({ ...e.chunk, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, k);
  }
}
