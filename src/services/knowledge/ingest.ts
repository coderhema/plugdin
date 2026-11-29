import type { DocType, KnowledgeDocument } from '../../types';
import { chunkText, tokenize } from './text';
import type { Chunk } from './types';

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_LIBRARY_BYTES = 250 * 1024 * 1024;
const CHARS_PER_PAGE = 3000;

/** Extensions and MIME types accepted by the file picker (Android needs both). */
export const ACCEPT_ATTR = [
  '.pdf',
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.docx',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');

const MIME_TO_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
  'text/tab-separated-values': 'tsv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'bmp', 'tif', 'tiff']);

export interface IngestResult {
  doc: KnowledgeDocument;
  chunks: Chunk[];
}

function newId(): string {
  return `doc-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 6)}`;
}

function extOf(name: string, mime = ''): string {
  const fromName = name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : '';
  if (fromName && fromName !== name.toLowerCase()) return fromName;
  const cleanMime = mime.split(';')[0].trim().toLowerCase();
  return MIME_TO_EXT[cleanMime] ?? fromName;
}

function typeOf(ext: string): DocType {
  if (ext === 'pdf') return 'PDF';
  if (ext === 'csv' || ext === 'tsv') return 'CSV';
  if (ext === 'xlsx' || ext === 'xls') return 'Sheet';
  return 'Doc';
}

function topKeywords(text: string, n = 9): string[] {
  const counts = new Map<string, number>();
  for (const t of tokenize(text.slice(0, 60_000))) {
    if (t.length < 4 || /^\d/.test(t)) continue;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([w]) => w);
}

function failed(file: File, ext: string, error: string): IngestResult {
  return {
    doc: {
      id: newId(),
      name: file.name,
      type: typeOf(ext),
      sizeBytes: file.size,
      pages: 0,
      sensitivity: 'internal',
      lastIndexedAt: new Date().toISOString(),
      status: 'parse_failed',
      parseError: error,
      keywords: [],
      summary: 'Could not read this file.',
      hasText: false,
      chunkCount: 0,
    },
    chunks: [],
  };
}

function succeeded(
  file: File,
  ext: string,
  pages: number,
  parts: { locator: string; text: string }[]
): IngestResult {
  const id = newId();
  const chunks: Chunk[] = parts.map((p, i) => ({
    id: `${id}:${i}`,
    docId: id,
    docName: file.name,
    locator: p.locator,
    text: p.text,
  }));
  const all = parts.map((p) => p.text).join('\n');
  const first = all.replace(/\s+/g, ' ').trim().slice(0, 140);
  return {
    doc: {
      id,
      name: file.name,
      type: typeOf(ext),
      sizeBytes: file.size,
      pages,
      sensitivity: 'internal',
      lastIndexedAt: new Date().toISOString(),
      status: 'indexed',
      keywords: topKeywords(all),
      summary: first ? `${first}${all.length > 140 ? '…' : ''}` : 'Text extracted on this device.',
      hasText: true,
      chunkCount: chunks.length,
    },
    chunks,
  };
}

/** Minimal RFC 4180-style CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') inQuotes = false;
      else cell += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

export function csvToParts(text: string, delimiter = ','): { locator: string; text: string }[] {
  const rows = parseCsv(text, delimiter);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim());
  const body = rows.slice(1);
  const parts: { locator: string; text: string }[] = [];
  const toLine = (r: string[]) => header.map((h, i) => `${h || `col${i + 1}`}: ${(r[i] ?? '').trim()}`).join(' | ');
  let buf: string[] = [];
  let start = 2; // first body row is spreadsheet row 2
  let chars = 0;
  body.forEach((r, i) => {
    const line = toLine(r);
    if (buf.length > 0 && chars + line.length > 900) {
      parts.push({ locator: buf.length === 1 ? `row ${start}` : `rows ${start}–${start + buf.length - 1}`, text: buf.join('\n') });
      buf = [];
      chars = 0;
      start = i + 2;
    }
    buf.push(line);
    chars += line.length;
  });
  if (buf.length) parts.push({ locator: buf.length === 1 ? `row ${start}` : `rows ${start}–${start + buf.length - 1}`, text: buf.join('\n') });
  return parts;
}

async function readDocx(file: File): Promise<IngestResult> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  // Browser build of mammoth accepts arrayBuffer; the Node build wants a Buffer.
  const input =
    typeof Buffer !== 'undefined'
      ? { arrayBuffer, buffer: Buffer.from(arrayBuffer) }
      : { arrayBuffer };
  const result = await mammoth.extractRawText(input);
  const text = (result.value ?? '').trim();
  if (text.length < 20) {
    return failed(file, 'docx', 'This Word file has almost no readable text. Try exporting it as a PDF or a .txt file.');
  }
  const pieces = chunkText(text);
  return succeeded(
    file,
    'docx',
    Math.max(1, Math.ceil(text.length / CHARS_PER_PAGE)),
    pieces.map((t, i) => ({ locator: `part ${i + 1}`, text: t }))
  );
}

async function openPdf(pdfjs: typeof import('pdfjs-dist'), data: Uint8Array) {
  try {
    return await pdfjs.getDocument({ data }).promise;
  } catch {
    // Some browsers fail the module worker. Retry on the main thread.
    return await pdfjs.getDocument({ data, useWorkerFetch: false, isEvalSupported: false, disableWorker: true } as Parameters<typeof pdfjs.getDocument>[0]).promise;
  }
}

async function readPdf(file: File): Promise<IngestResult> {
  const pdfjs = await import('pdfjs-dist');
  if (typeof window !== 'undefined') {
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    const workerSrc =
      typeof worker === 'string' && worker.startsWith('/')
        ? new URL(worker, window.location.origin).href
        : worker;
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  }
  const data = new Uint8Array(await file.arrayBuffer());
  let pdf;
  try {
    pdf = await openPdf(pdfjs, data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/password/i.test(msg)) return failed(file, 'pdf', 'This PDF is password protected. Remove the password and add it again.');
    return failed(file, 'pdf', 'This PDF could not be opened. Re-export it from the original program and add it again.');
  }
  const parts: { locator: string; text: string }[] = [];
  let totalChars = 0;
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const text = content.items
      .map((it) => ('str' in it ? it.str + ('hasEOL' in it && it.hasEOL ? '\n' : ' ') : ''))
      .join('')
      .replace(/[ \t]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .trim();
    totalChars += text.length;
    for (const piece of chunkText(text)) parts.push({ locator: `p. ${p}`, text: piece });
  }
  const pages = pdf.numPages;
  if (totalChars < 40 * Math.max(1, Math.min(pages, 3))) {
    return failed(file, 'pdf', 'This PDF is scanned images with no readable text. Add the original text version or a CSV export instead.');
  }
  return succeeded(file, 'pdf', pages, parts);
}

export async function ingestFile(file: File, alreadyUsedBytes = 0): Promise<IngestResult> {
  const ext = extOf(file.name, file.type);
  if (file.size > MAX_FILE_BYTES) {
    return failed(file, ext, 'This file is over 25 MB. Split it or add a smaller version.');
  }
  if (alreadyUsedBytes + file.size > MAX_LIBRARY_BYTES) {
    return failed(file, ext, 'These files would go over the 250 MB limit for this browser. Remove a file and try again.');
  }
  try {
    if (ext === 'pdf') return await readPdf(file);
    if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
      const text = await file.text();
      if (text.trim().length < 20) return failed(file, ext, 'This file has almost no text in it.');
      const pieces = chunkText(text);
      return succeeded(
        file,
        ext,
        Math.max(1, Math.ceil(text.length / CHARS_PER_PAGE)),
        pieces.map((t, i) => ({ locator: `part ${i + 1}`, text: t }))
      );
    }
    if (ext === 'csv' || ext === 'tsv') {
      const text = await file.text();
      const parts = csvToParts(text, ext === 'tsv' ? '\t' : ',');
      if (parts.length === 0) return failed(file, ext, 'This sheet has no rows to read.');
      return succeeded(file, ext, Math.max(1, Math.ceil(text.length / CHARS_PER_PAGE)), parts);
    }
    if (ext === 'xlsx' || ext === 'xls') {
      return failed(file, ext, 'Excel files are not read yet. In Excel choose File → Save As → CSV, then add the CSV.');
    }
    if (ext === 'docx') return await readDocx(file);
    if (ext === 'doc') {
      return failed(file, ext, 'Older .doc Word files are not read. Save it as a .docx or PDF, then add that.');
    }
    if (IMAGE_EXTS.has(ext)) {
      return failed(file, ext, 'Images are not read yet. Add a PDF, Word, text or CSV file instead.');
    }
    return failed(file, ext, 'This file type is not supported yet. Add a PDF, Word (.docx), CSV, TXT or Markdown file.');
  } catch {
    return failed(file, ext, 'This file could not be read. Try saving it again and adding the new copy.');
  }
}
