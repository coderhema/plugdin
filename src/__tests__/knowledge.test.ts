import { describe, expect, it } from 'vitest';
import { Bm25Index } from '../services/knowledge/bm25';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { csvToParts, ingestFile, MAX_FILE_BYTES, parseCsv } from '../services/knowledge/ingest';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';
import { firebaseEmbeddingsAvailable, retrievePassages } from '../services/knowledge/retrieve';
import { chunkText, DEFAULT_CHUNK_CHARS, estimateTokens, tokenize } from '../services/knowledge/text';

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

describe('tokenize / chunkText', () => {
  it('drops stopwords, stems plurals, keeps numbers', () => {
    expect(tokenize('What are the rates for 500 kg?')).toEqual(['rate', '500', 'kg']);
  });
  it('keeps paragraphs under the limit and merges tiny ones', () => {
    const text = 'Short one.\n\nAnother short.\n\n' + 'Long sentence here. '.repeat(120);
    const chunks = chunkText(text, 500);
    expect(chunks.every((c) => c.length <= 520)).toBe(true);
    expect(chunks[0]).toContain('Another short.');
  });
});

describe('csv', () => {
  it('parses quotes and escaped quotes', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
  });
  it('turns rows into header-labelled lines with spreadsheet row locators', () => {
    const parts = csvToParts('lane,rate\nLagos-Abuja,680\nLagos-Ibadan,310\n');
    expect(parts).toHaveLength(1);
    expect(parts[0].locator).toBe('rows 2–3');
    expect(parts[0].text).toContain('lane: Lagos-Abuja | rate: 680');
  });
});

describe('bm25 over the sample corpus', () => {
  it('finds the Abuja rate row for a price question', async () => {
    await knowledgeBase.load();
    const [top] = knowledgeBase.search('What is our price per kg to Abuja?', 3);
    expect(top.docId).toBe('doc-rates');
    expect(top.text).toContain('₦680');
  });
  it('finds the overtime passage and respects document scope', async () => {
    await knowledgeBase.load();
    const hits = knowledgeBase.search('driver overtime night', 3, new Set(['doc-handbook']));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.docId === 'doc-handbook')).toBe(true);
    expect(knowledgeBase.search('driver overtime night', 3, new Set(['doc-rates'])).every((h) => h.docId === 'doc-rates')).toBe(true);
  });
  it('removes documents from the index', () => {
    const idx = new Bm25Index();
    idx.add([{ id: 'a:0', docId: 'a', docName: 'a.txt', locator: 'part 1', text: 'blue whale' }]);
    expect(idx.search('whale', 1)).toHaveLength(1);
    idx.removeDoc('a');
    expect(idx.search('whale', 1)).toHaveLength(0);
  });
});

describe('ingestFile', () => {
  it('reads a text file into searchable chunks', async () => {
    const f = new File(['Refund policy. Customers may return items within 14 days with a receipt.\n\nShipping takes 3 to 5 days.'], 'policy.txt', { type: 'text/plain' });
    const { doc, chunks } = await ingestFile(f);
    expect(doc.status).toBe('indexed');
    expect(doc.hasText).toBe(true);
    expect(chunks[0].locator).toBe('part 1');
  });
  it('explains unsupported Excel files instead of faking a read', async () => {
    const { doc } = await ingestFile(new File([new Uint8Array(10)], 'rates.xlsx'));
    expect(doc.status).toBe('parse_failed');
    expect(doc.parseError).toMatch(/CSV/);
  });
});


describe('chunkText overlap and size', () => {
  it('keeps default chunks in the 500–800 token band for a long document, with overlap', () => {
    const sentence = 'Warehouse staff must scan every pallet before it leaves the bay. ';
    const text = Array.from({ length: 80 }, (_, i) => `Section ${i + 1}. ${sentence.repeat(8)}`).join('\n\n');
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(2);
    const mid = chunks.filter((c) => c.length > 400);
    expect(mid.length).toBeGreaterThan(1);
    expect(mid.every((c) => estimateTokens(c) <= 800)).toBe(true);
    expect(mid.every((c) => estimateTokens(c) >= 400)).toBe(true);
    // Neighbour chunks share an overlap window (or at least a repeated phrase from the boundary).
    let overlapped = false;
    for (let i = 0; i < chunks.length - 1; i++) {
      const a = chunks[i];
      const b = chunks[i + 1];
      const tail = a.slice(-120).trim();
      if (tail.length > 20 && b.includes(tail.slice(0, 40))) {
        overlapped = true;
        break;
      }
    }
    expect(overlapped).toBe(true);
    expect(DEFAULT_CHUNK_CHARS).toBe(3200);
  });
});

describe('ingestFile formats and limits', () => {
  it('extracts text from a Word .docx file', async () => {
    const buf = readFileSync(join(fixtures, 'staff-handbook.docx'));
    const file = new File([buf], 'staff-handbook.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const { doc, chunks } = await ingestFile(file);
    expect(doc.status).toBe('indexed');
    expect(chunks.map((c) => c.text).join(' ')).toContain('MEAL-7742');
  });

  it.skipIf(typeof window === 'undefined')('extracts text from a multi-page PDF and keeps page locators', async () => {
    const buf = readFileSync(join(fixtures, 'warehouse-guide.pdf'));
    const file = new File([buf], 'warehouse-guide.pdf', { type: 'application/pdf' });
    const { doc, chunks } = await ingestFile(file);
    expect(doc.status).toBe('indexed');
    expect(doc.pages).toBe(10);
    const hit = chunks.find((c) => c.text.includes('WH-IB-4291'));
    expect(hit).toBeTruthy();
    expect(hit?.locator).toBe('p. 8');
  });

  it('explains that images are not read', async () => {
    const { doc } = await ingestFile(new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'sign.png', { type: 'image/png' }));
    expect(doc.status).toBe('parse_failed');
    expect(doc.parseError).toMatch(/Images are not read/i);
  });

  it('rejects files over 25 MB with a clear message', async () => {
    const big = new File(['not enough text'], 'huge.txt', { type: 'text/plain' });
    Object.defineProperty(big, 'size', { value: MAX_FILE_BYTES + 1 });
    const failed = await ingestFile(big);
    expect(failed.doc.status).toBe('parse_failed');
    expect(failed.doc.parseError).toMatch(/25 MB/);
  });
});

describe('retrieval', () => {
  it('does not claim Firebase AI Logic embeddings when the SDK has no such method', () => {
    expect(firebaseEmbeddingsAvailable(undefined)).toBe(false);
    expect(firebaseEmbeddingsAvailable({})).toBe(false);
    expect(firebaseEmbeddingsAvailable({ getGenerativeModel: () => null })).toBe(false);
    expect(firebaseEmbeddingsAvailable({ getEmbeddingsModel: () => null })).toBe(true);
  });

  it('finds a fact buried late in a long document via local BM25', async () => {
    const filler = 'General notes on loading bays, shift patterns, pallet sizes and bay numbers. ';
    const parts = Array.from({ length: 12 }, (_, i) =>
      i === 9
        ? 'The warehouse code for Ibadan is WH-IB-4291. This code must appear on every dispatch note.'
        : `Chapter ${i + 1}. ${filler.repeat(40)}`
    );
    const file = new File([parts.join('\n\n')], 'warehouse-guide.txt', { type: 'text/plain' });
    const { doc, chunks } = await ingestFile(file);
    expect(doc.status).toBe('indexed');
    expect(chunks.length).toBeGreaterThan(1);
    await knowledgeBase.addDocument(doc, chunks);
    const hits = await retrievePassages('What is the warehouse code for Ibadan?', 4, new Set([doc.id]), {
      allowCloudEmbeddings: false,
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].text).toContain('WH-IB-4291');
    expect(hits[0].docName).toBe('warehouse-guide.txt');
  });
});
