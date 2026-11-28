import type { Sensitivity } from './types';
import type { DeviceStatus, Origin, Policy, RouteDecision } from './types';

/**
 * Gemini Nano in Chrome has a small context window (Firebase's on-device docs cite a 9,216-token
 * ceiling for on-device requests). Keep a wide margin below that for the system prompt and the answer.
 */
export const DEVICE_TOKEN_BUDGET = 5000;
/** Passages sent to the device model for a normal question. */
export const DEVICE_PASSAGES = 4;
/** Passages gathered when a question spans several documents. */
export const WIDE_PASSAGES = 14;

const HEAVY_INTENT =
  /\b(compare|comparison|across|versus|vs\.?|summari[sz]e (?:the )?(?:full|whole|entire|all)|entire|whole (?:document|file)|every (?:file|document)|all (?:the |of the )?(?:files|documents))\b/i;

export interface TouchedDoc {
  id: string;
  name: string;
  sensitivity: Sensitivity;
  pages: number;
  /** Estimated tokens if the whole document were sent. */
  tokens: number;
}

export interface RouteInput {
  question: string;
  /** Characters of chat history that would be added to the prompt. */
  historyChars: number;
  /** Tokens of the passages selected for a normal (narrow) question. */
  narrowTokens: number;
  /** Distinct (document, locator) pairs among the narrow passages. */
  narrowPages: number;
  /** Documents the narrow passages came from, plus any the user @mentioned. */
  narrowDocs: TouchedDoc[];
  /** Documents the wide retrieval came from, plus any the user @mentioned. */
  wideDocs: TouchedDoc[];
  explicitMentions: number;
  noMatch: boolean;
  policy: Policy;
  privateMode: boolean;
  deviceStatus: DeviceStatus;
}

export function isHeavyQuestion(question: string, explicitMentions: number): boolean {
  return explicitMentions > 1 || HEAVY_INTENT.test(question);
}

const fmt = (n: number) => n.toLocaleString('en-NG');

/**
 * Pure routing decision. No model call, no network. The Firebase SDK decides whether the device
 * model is actually present; this function decides where the job is *allowed and sensible* to run.
 */
export function decideRoute(input: RouteInput): RouteDecision {
  const heavy = isHeavyQuestion(input.question, input.explicitMentions);
  const docs = heavy ? input.wideDocs : input.narrowDocs;
  const estTokens = heavy
    ? 150 + Math.ceil(input.question.length / 4) + docs.reduce((s, d) => s + d.tokens, 0)
    : 150 + Math.ceil(input.question.length / 4) + Math.ceil(input.historyChars / 4) + input.narrowTokens;
  const pagesTouched = heavy ? docs.reduce((s, d) => s + d.pages, 0) : input.narrowPages;
  const docsTouched = docs.length;
  const { policy } = input;
  const base = { estTokens, docsTouched, pagesTouched };
  const deviceUp = input.deviceStatus === 'ready';

  if (input.noMatch) {
    return {
      ...base,
      origin: 'on_device',
      reason: 'No passage in your files matched, so no model was needed.',
    };
  }

  const tooBig =
    estTokens > DEVICE_TOKEN_BUDGET || docsTouched > policy.cloudAboveDocs || pagesTouched > policy.cloudAbovePages;

  let wantCloud = false;
  let cloudWhy = '';
  if (policy.mode === 'always_cloud') {
    wantCloud = true;
    cloudWhy = 'Your policy sends every job to the cloud.';
  } else if (tooBig) {
    wantCloud = true;
    cloudWhy = heavy
      ? `Compared ${fmt(docsTouched)} document${docsTouched === 1 ? '' : 's'} (${fmt(pagesTouched)} pages): too big for the device.`
      : `About ${fmt(estTokens)} tokens across ${fmt(docsTouched)} document${docsTouched === 1 ? '' : 's'}: too big for the device.`;
  } else if (!deviceUp && input.deviceStatus !== 'downloading' && input.deviceStatus !== 'downloadable') {
    wantCloud = true;
    cloudWhy = "This browser can't run the on-device model.";
  } else if (!deviceUp) {
    wantCloud = true;
    cloudWhy = 'The on-device model is not ready yet.';
  }

  if (!wantCloud) {
    const passageCount = Math.max(1, input.narrowPages);
    return {
      ...base,
      origin: 'on_device',
      reason: `Short question, ${fmt(passageCount)} passage${passageCount === 1 ? '' : 's'}${
        docs.some((d) => d.sensitivity === 'confidential') ? ', includes Confidential files' : ', nothing Confidential'
      }: ran on this device.`,
    };
  }

  const touchesConfidential = docs.some((d) => d.sensitivity === 'confidential');
  const cloudOrigin: Origin = 'cloud';

  if (touchesConfidential && policy.neverCloudConfidential) {
    const names = docs.filter((d) => d.sensitivity === 'confidential').map((d) => d.name);
    return {
      ...base,
      origin: cloudOrigin,
      blocked: !deviceUp && policy.mode !== 'device_only' && !tooBig ? 'device_unavailable' : 'confidential_needs_cloud',
      reason: `${cloudWhy} ${names.length === 1 ? 'A Confidential file is involved' : `${names.length} Confidential files are involved`}, and Confidential files never leave this device.`,
    };
  }
  if (policy.mode === 'device_only') {
    return {
      ...base,
      origin: cloudOrigin,
      blocked: 'private_mode_too_big',
      reason: `${cloudWhy} Your policy is device only, so nothing was sent.`,
    };
  }
  if (input.privateMode) {
    return {
      ...base,
      origin: cloudOrigin,
      blocked: !deviceUp && !tooBig ? 'device_unavailable' : 'private_mode_too_big',
      reason: `${cloudWhy} Private mode is on, so nothing was sent.`,
    };
  }
  return {
    ...base,
    origin: cloudOrigin,
    needsConsent: policy.askBeforeCloud,
    reason: `${cloudWhy} Sent to the cloud.`,
  };
}
