import { SCENARIOS } from '../../scenarios';
import type { AssistantProfile } from '../../types';
import type { Passage } from '../knowledge/types';

const TONE: Record<AssistantProfile['tone'], string> = {
  plain: 'Plain, short sentences. No jargon.',
  formal: 'Formal and precise. Cite each fact with its passage number.',
  warm: 'Warm and friendly, still brief.',
};

export function systemInstruction(a: AssistantProfile): string {
  const scenario = a.scenario === 'personal' ? 'personal' : 'business';
  const role = SCENARIOS[scenario].roleLine(a.name, a.companyName);
  const lines = [
    `${role} ${a.jobLine}`,
    `Tone: ${TONE[a.tone]}`,
  ];
  if (a.alwaysDo.length) lines.push(`Always: ${a.alwaysDo.join('; ')}`);
  if (a.neverDo.length) lines.push(`Never: ${a.neverDo.join('; ')}`);
  lines.push(
    'Answer only from the numbered passages. Cite a used passage as [1] or [2] right after the fact. Do not write file names, page numbers or the word Source — the app shows them.',
    `If the passages do not contain the answer, reply exactly: ${a.unknownReply}`,
    'Do not use outside knowledge. Do not invent numbers. Keep the answer under 80 words unless asked for more.'
  );
  return lines.join('\n');
}

export function buildAskPrompt(
  a: AssistantProfile,
  question: string,
  passages: Passage[],
  history: { role: 'user' | 'assistant'; text: string }[]
): string {
  const ctx = passages.map((p, i) => `[${i + 1}] (${p.docName}, ${p.locator})\n${p.text}`).join('\n\n');
  const recent = history
    .slice(-2)
    .map((h) => `${h.role === 'user' ? 'User' : a.name}: ${h.text.replace(/\s+/g, ' ').slice(0, 200)}`)
    .join('\n');
  return [
    systemInstruction(a),
    `Passages:\n${ctx}`,
    recent ? `Earlier:\n${recent}` : '',
    `Question: ${question}`,
    'Answer:',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Pull [n] citations out of the answer text. Returns clean text and the passages that were cited. */
export function extractCitations(text: string, passages: Passage[]): { text: string; cited: Passage[] } {
  const used = new Set<number>();
  for (const m of text.matchAll(/\[(\d{1,2})\]/g)) used.add(Number(m[1]));
  const cited = [...used].filter((n) => n >= 1 && n <= passages.length).map((n) => passages[n - 1]);
  const clean = text
    .replace(/\s*\[(?:\d{1,2})(?:\s*,\s*\d{1,2})*\]/g, '')
    .replace(/\n+(?:Reply|Answer)\s*:?\s*$/i, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return { text: clean, cited };
}

export function tonePrompt(tone: AssistantProfile['tone'], rules: string[]): string {
  return [
    'Write one sample reply (two sentences max) that a business assistant might give to the question "What is the price per kg from Lagos to Abuja?".',
    'Use these made-up facts only: standard rate N680 per kg under 500 kg, N540 per kg from 500 kg, minimum fee N45,000, source Lagos_Abuja_Rate_Card_2026.xlsx row 12.',
    `Tone: ${TONE[tone]}`,
    rules.length ? `Follow these rules: ${rules.join(' ')}` : '',
    'Reply with the sample only.',
  ]
    .filter(Boolean)
    .join('\n');
}
