/** Rough token estimate (~4 characters per token). Good enough for routing decisions. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Target chunk size for retrieval: about 500–800 tokens, with a short overlap. */
export const CHUNK_TARGET_TOKENS = 650;
export const CHUNK_MAX_TOKENS = 800;
export const CHUNK_OVERLAP_TOKENS = 100;
export const DEFAULT_CHUNK_CHARS = CHUNK_MAX_TOKENS * 4;
export const DEFAULT_CHUNK_OVERLAP_CHARS = CHUNK_OVERLAP_TOKENS * 4;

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

function splitUnits(text: string, max: number): string[] {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const units: string[] = [];
  for (const p of paragraphs) {
    if (p.length <= max) {
      units.push(p);
      continue;
    }
    const sentences = p.match(/[^.!?\n]+[.!?]*\s*/g) ?? [p];
    let buf = '';
    for (const raw of sentences) {
      const s = raw.trim();
      if (!s) continue;
      if (buf && buf.length + 1 + s.length > max) {
        units.push(buf);
        buf = '';
      }
      if (s.length > max) {
        if (buf) {
          units.push(buf);
          buf = '';
        }
        for (let i = 0; i < s.length; i += max) {
          const slice = s.slice(i, i + max).trim();
          if (slice) units.push(slice);
        }
      } else if (!buf) {
        buf = s;
      } else {
        buf += ` ${s}`;
      }
    }
    if (buf) units.push(buf);
  }
  // Merge tiny neighbours so a chunk carries enough context to be retrievable.
  const merged: string[] = [];
  for (const unit of units) {
    const last = merged[merged.length - 1];
    if (last && last.length < 220 && last.length + unit.length + 2 <= max) {
      merged[merged.length - 1] = `${last}\n\n${unit}`;
    } else {
      merged.push(unit);
    }
  }
  return merged;
}

/**
 * Split text into chunks of roughly `max` characters (default: ~800 tokens),
 * preferring paragraph then sentence boundaries, with overlap between neighbours.
 */
export function chunkText(text: string, max = DEFAULT_CHUNK_CHARS): string[] {
  const units = splitUnits(text, max);
  if (units.length === 0) return [];
  const overlap = max >= 400 ? Math.min(Math.floor(max * 0.2), DEFAULT_CHUNK_OVERLAP_CHARS) : 0;
  const chunks: string[] = [];
  let start = 0;
  while (start < units.length) {
    let end = start;
    let len = 0;
    while (end < units.length) {
      const add = units[end].length + (end > start ? 2 : 0);
      if (end > start && len + add > max) break;
      len += add;
      end += 1;
    }
    if (end === start) end = start + 1;
    chunks.push(units.slice(start, end).join('\n\n'));
    if (end >= units.length) break;
    if (overlap === 0) {
      start = end;
      continue;
    }
    let back = end;
    let backLen = 0;
    while (back > start && backLen < overlap) {
      back -= 1;
      backLen += units[back].length + (backLen > 0 ? 2 : 0);
    }
    start = back === start ? start + 1 : back;
  }
  return chunks;
}
