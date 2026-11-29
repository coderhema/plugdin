import { SCENARIOS } from '../../scenarios';
import type { AssistantProfile } from '../../types';

export type SmallTalkKind = 'greeting' | 'thanks' | 'how_are_you' | 'capabilities';

const FILE_HINT =
  /\b(file|files|doc|docs|document|pdf|policy|policies|price|prices|rate|rates|invoice|page|upload|confidential|warehouse|faq|faqs|note|notes)\b/i;

const PURE_GREETING =
  /^(hi|hello|hey|howdy|yo|hiya|sup|good\s+(morning|afternoon|evening)|greetings)(?:\s+\w{2,20})?$/i;
const THANKS = /^(thanks|thank\s*you|thx|cheers|ty)(?:\s+\w{2,20})?$/i;
const HOW_ARE_YOU =
  /^(how\s+are\s+you(?:\s+doing)?|how'?s\s+it\s+going|what'?s\s+up|whats\s+up|how\s+do\s+you\s+do)$/i;
const CAPABILITIES =
  /^(what\s+can\s+you\s+do|what\s+do\s+you\s+do|who\s+are\s+you|what\s+are\s+you|help(?:\s+me)?|what\s+can\s+you\s+help\s+(?:me\s+)?with)$/i;

function normalize(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^[“"']+|[”"']+$/g, '')
    .replace(/[?!.,]+$/g, '')
    .replace(/\s+/g, ' ');
}

/** True for short greetings, thanks, and “what can you do” style chat — not file questions. */
export function detectSmallTalk(text: string): SmallTalkKind | null {
  const clean = normalize(text);
  if (!clean || clean.length > 80) return null;
  const words = clean.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 10) return null;
  if (FILE_HINT.test(clean)) return null;
  if (PURE_GREETING.test(clean)) return 'greeting';
  if (THANKS.test(clean)) return 'thanks';
  if (HOW_ARE_YOU.test(clean)) return 'how_are_you';
  if (CAPABILITIES.test(clean)) return 'capabilities';
  return null;
}

/** Instant local replies reserved for the shortest greetings and thanks. */
export function isPureGreeting(kind: SmallTalkKind): boolean {
  return kind === 'greeting' || kind === 'thanks';
}

export function smallTalkReply(kind: SmallTalkKind, assistant: AssistantProfile): string {
  const scenario = assistant.scenario === 'personal' ? 'personal' : 'business';
  const intro = SCENARIOS[scenario].smallTalkIntro(assistant.name, assistant.companyName);
  switch (kind) {
    case 'thanks':
      return scenario === 'personal'
        ? `You’re welcome. Ask me anything from your notes whenever you’re ready.`
        : `You’re welcome. Ask me anything from ${assistant.companyName}’s files whenever you’re ready.`;
    case 'how_are_you':
      return `I’m doing well, thanks. ${intro}`;
    case 'capabilities':
      return intro;
    default:
      return `Hi — ${intro}`;
  }
}

/** Short system prompt when a small-talk turn still goes to Firebase AI Logic (no file passages). */
export function smallTalkSystemPrompt(assistant: AssistantProfile): string {
  const scenario = assistant.scenario === 'personal' ? 'personal' : 'business';
  const intro = SCENARIOS[scenario].smallTalkIntro(assistant.name, assistant.companyName);
  const tone = assistant.tone === 'warm' ? 'Warm and friendly, still brief.' : 'Plain, short sentences.';
  return [
    `You are ${assistant.name}.`,
    `Tone: ${tone}`,
    `The user is making small talk. Reply in one or two short sentences. Do not invent facts from files.`,
    `You may include this one-line intro of what you can do: ${intro}`,
  ].join('\n');
}

export function buildSmallTalkPrompt(
  assistant: AssistantProfile,
  question: string,
  history: { role: 'user' | 'assistant'; text: string }[]
): string {
  const recent = history
    .slice(-2)
    .map((h) => `${h.role === 'user' ? 'User' : assistant.name}: ${h.text.replace(/\s+/g, ' ').slice(0, 160)}`)
    .join('\n');
  return [smallTalkSystemPrompt(assistant), recent ? `Earlier:\n${recent}` : '', `User: ${question}`, 'Reply:']
    .filter(Boolean)
    .join('\n\n');
}
