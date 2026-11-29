import type { DeviceInfo, GenerateOptions, Generated, ModelBackend } from './backend';

/**
 * Not a model. Quotes the best passages back. Lets us exercise retrieval, routing, consent and the
 * UI end to end with no Firebase config. Never used when Firebase is configured.
 */
export class ExtractiveBackend implements ModelBackend {
  readonly label = 'Extractive check (no model)';

  async warmup() {}
  async device(): Promise<DeviceInfo> {
    return { status: 'ready', detail: 'extractive check · no model' };
  }

  async prepareDevice(onProgress: (pct: number) => void): Promise<void> {
    onProgress(100);
  }

  async generate(prompt: string, opts: GenerateOptions): Promise<Generated> {
    const passages = [...prompt.matchAll(/\[(\d+)\] \(([^)]*)\)\n([\s\S]*?)(?=\n\n\[\d+\] \(|\n\nEarlier in this chat:|\n\nQuestion:)/g)];
    const take = passages.slice(0, 2);
    const text = take.length
      ? take.map((m) => `${m[3].trim().slice(0, 360)} [${m[1]}]`).join(' ')
      : 'No passages were provided.';
    for (const word of text.split(' ')) {
      if (opts.signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
      opts.onToken(`${word} `);
      await new Promise((r) => setTimeout(r, 8));
    }
    return { text, origin: opts.origin };
  }
}

