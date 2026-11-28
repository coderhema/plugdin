/** Rough token estimate (~4 characters per token). Good enough for routing decisions. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

const STOPWORDS = new Set(
  (
    'a an and are as at be but by for from has have how i if in into is it its of on or our s so than that the their ' +
    'then there these this to us was we were what when where which who why will with you your do does did can could ' +
    'should would about all any me my not no per'
  ).split(' ')
);

/** Lowercase word tokens with a light plural stem and stopwords removed. Numbers and currency amounts are kept. */
export function tokenize(text: string): string[] {
  const raw = text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.,]*[\p{L}\p{N}]|[\p{L}\p{N}]/gu) ?? [];
  const out: string[] = [];
  for (const word of raw) {
    const w = word.replace(/[.,]+$/g, '');
    if (!w || STOPWORDS.has(w)) continue;
    out.push(stem(w));
  }
  return out;
}

function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Split text into chunks of roughly `max` characters, preferring paragraph then sentence boundaries. */
export function chunkText(text: string, max = 900): string[] {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const pieces: string[] = [];
  for (const p of paragraphs) {
    if (p.length <= max) {
      pieces.push(p);
      continue;
    }
    const sentences = p.match(/[^.!?\n]+[.!?]*\s*/g) ?? [p];
    let buf = '';
    for (const s of sentences) {
      if (buf && buf.length + s.length > max) {
        pieces.push(buf.trim());
        buf = '';
      }
      if (s.length > max) {
        for (let i = 0; i < s.length; i += max) pieces.push(s.slice(i, i + max).trim());
      } else {
        buf += s;
      }
    }
    if (buf.trim()) pieces.push(buf.trim());
  }
  // Merge tiny neighbours so a chunk carries enough context to be retrievable.
  const merged: string[] = [];
  for (const piece of pieces) {
    const last = merged[merged.length - 1];
    if (last && last.length < 220 && last.length + piece.length + 2 <= max) {
      merged[merged.length - 1] = `${last}\n\n${piece}`;
    } else {
      merged.push(piece);
    }
  }
  return merged;
}
