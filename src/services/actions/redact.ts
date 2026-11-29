const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /\+?\d[\d\s().-]{7,}\d/g;
const ACCOUNT = /\b(?:acct|account|iban|nuban)[:\s#-]*[A-Z0-9]{6,}\b/gi;

/** Strip obvious personal details from a passage before it can leave the device. */
export function redactExcerpt(text: string, maxChars = 1200): { text: string; changed: boolean } {
  const trimmed = text.replace(/\s+/g, ' ').trim().slice(0, maxChars);
  const redacted = trimmed.replace(EMAIL, '[email]').replace(PHONE, '[phone]').replace(ACCOUNT, '[account]');
  return { text: redacted, changed: redacted !== trimmed };
}

export function plannerSafeContext(input: {
  question: string;
  fileNames: string[];
  confidentialNames: string[];
  publicExcerpts: string[];
}): string {
  const lines = [
    `Request: ${input.question}`,
    input.fileNames.length ? `Files on this device: ${input.fileNames.join(', ')}` : 'No files on this device.',
  ];
  if (input.confidentialNames.length) {
    lines.push(
      `Confidential files (do not include their contents; refer to them by name only): ${input.confidentialNames.join(', ')}`
    );
  }
  if (input.publicExcerpts.length) {
    lines.push('Non-confidential excerpts:');
    for (const excerpt of input.publicExcerpts.slice(0, 4)) {
      lines.push(`- ${excerpt.slice(0, 400)}`);
    }
  }
  return lines.join('\n');
}
