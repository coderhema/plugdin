import { describe, expect, it } from 'vitest';
import { Bm25Index } from '../services/knowledge/bm25';
import { csvToParts, ingestFile, parseCsv } from '../services/knowledge/ingest';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';
import { chunkText, tokenize } from '../services/knowledge/text';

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
