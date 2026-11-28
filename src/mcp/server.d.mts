export const SERVER_VERSION: string;
export function tokenize(text: string): string[];
export function buildIndex(chunks: { id: string; docId: string; docName: string; locator: string; text: string }[]): {
  search(query: string, k: number, allow?: (c: { docId: string }) => boolean): { id: string; docId: string; score: number }[];
};
export interface McpKnowledge {
  format: 'plugdin-knowledge/1';
  workspace: { company: string; assistant: string; location: string; jobLine: string };
  rules: { tone: string; alwaysDo: string[]; neverDo: string[]; unknownReply: string };
  policy: { mode: string; neverCloudConfidential: boolean };
  files: { id: string; name: string; type: string; pages: number; sensitivity: string; chunkCount: number }[];
  withheld?: { confidential: number };
  tools?: { name: string; description: string; inputSchema: unknown; handler: string }[];
  chunks: { id: string; docId: string; docName: string; locator: string; text: string }[];
  [k: string]: unknown;
}
export function createServer(
  knowledge: McpKnowledge,
  env?: Record<string, string | undefined>
): {
  handle(msg: unknown): unknown;
  tools: { name: string }[];
  summary: { company: string; assistant: string; files: number; passages: number; withheld: number; ceiling: string };
};
export function loadKnowledge(path?: string): McpKnowledge;
export function runStdio(server: { handle(msg: unknown): unknown }, input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream): void;
