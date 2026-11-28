import type { Policy } from '../services/ai/types';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';
import type { AssistantProfile, CustomToolItem, KnowledgeDocument } from '../types';
import serverSource from './server.mjs?raw';
import { makeZip } from './zip';

export interface BundleSummary {
  folder: string;
  zipName: string;
  files: number;
  passages: number;
  withheldConfidential: number;
  skippedUnreadable: number;
  webhookToolsSkipped: number;
}

export interface BundleInput {
  assistant: AssistantProfile;
  documents: KnowledgeDocument[];
  policy: Policy;
  customTools: CustomToolItem[];
}

export function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workspace';
}

function parseSchema(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return { type: 'object', properties: {} };
  }
}

/** Why the export is not allowed, or null if it is. The MCP app's model is usually a cloud model. */
export function exportBlockedReason(policy: Policy): string | null {
  return policy.mode === 'device_only'
    ? 'Your policy is device only. An MCP app sends what it reads to its own AI model, so nothing is exported.'
    : null;
}

export function buildMcpBundle(input: BundleInput, now = new Date()) {
  const { assistant, documents, policy, customTools } = input;
  const slug = slugify(assistant.companyName);
  const folder = `plugdin-mcp-${slug}`;

  const readable = documents.filter((d) => d.status === 'indexed' && knowledgeBase.hasText(d.id));
  const included = readable.filter((d) => d.sensitivity !== 'confidential');
  const withheld = readable.filter((d) => d.sensitivity === 'confidential').length;
  const chunks = included.flatMap((d) => knowledgeBase.chunksOf(d.id));
  const knowledgeTools = customTools.filter((t) => t.handlerType === 'knowledge');
  const webhookTools = customTools.filter((t) => t.handlerType === 'webhook');

  const knowledge = {
    format: 'plugdin-knowledge/1',
    exportedAt: now.toISOString(),
    workspace: {
      company: assistant.companyName,
      assistant: assistant.name,
      location: assistant.location,
      jobLine: assistant.jobLine,
    },
    rules: {
      tone: assistant.tone,
      alwaysDo: assistant.alwaysDo,
      neverDo: assistant.neverDo,
      unknownReply: assistant.unknownReply,
    },
    policy: { mode: policy.mode, neverCloudConfidential: true },
    files: included.map((d) => ({
      id: d.id,
      name: d.name,
      type: d.type,
      pages: d.pages,
      sensitivity: d.sensitivity,
      chunkCount: knowledgeBase.chunksOf(d.id).length,
    })),
    withheld: { confidential: withheld },
    tools: knowledgeTools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: parseSchema(t.inputSchema),
      handler: 'knowledge',
    })),
    chunks,
  };

  const serverName = `plugdin-${slug}`;
  const abs = `/ABSOLUTE/PATH/TO/${folder}/server.mjs`;
  const env = { PLUGDIN_MAX_SENSITIVITY: 'internal' };
  const stdio = { command: 'node', args: [abs], env };
  const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

  const readme = `# ${assistant.name} for ${assistant.companyName}: local MCP server

This folder is a Model Context Protocol (MCP) server that runs on your computer. It lets an MCP app
(Claude Desktop, Cursor, VS Code, and others) search ${assistant.companyName}'s files and follow ${assistant.name}'s rules.

- No account, no API key, no network calls. It reads \`knowledge.json\` in this folder.
- Needs Node.js 18 or newer. No \`npm install\`.
- Exported ${now.toISOString().slice(0, 10)} from Plugdin: ${included.length} file${included.length === 1 ? '' : 's'}, ${chunks.length} passages.

## What it will and won't share

An MCP app sends whatever a tool returns to its own AI model, which is usually in the cloud. So:

- **Confidential files are not in this bundle at all** (${withheld} withheld). They stay in Plugdin on the original device.
- Files labelled Internal are included. To return **Open files only** (private mode), set \`PLUGDIN_MAX_SENSITIVITY=open\` in the config's \`env\`.
- The server keeps no log of your questions and makes no network requests.
- Anyone with this folder can read its files. Treat it like the files themselves.

## Set up

1. Move this folder somewhere permanent. Check it runs:
   \`node server.mjs --check\`
2. Open the config file for your app, replace \`/ABSOLUTE/PATH/TO/${folder}\` with this folder's real path (on Windows use forward slashes, for example \`C:/Users/you/${folder}/server.mjs\`), and restart the app.
   - Claude Desktop: add the \`mcpServers\` entry from \`claude_desktop_config.json\` to its config file.
   - Cursor: save \`cursor-mcp.json\` as \`.cursor/mcp.json\` in your project, or in \`~/.cursor/mcp.json\`.
   - VS Code: save \`vscode-mcp.json\` as \`.vscode/mcp.json\`.

## Tools

| Tool | What it does |
|---|---|
| \`get_rules\` | ${assistant.name}'s tone, always/never rules, and what to say when the files don't have the answer. Call this first. |
| \`list_files\` | The files it can read. Withheld files are counted, never named. |
| \`search_knowledge\` | Best matching passages for a question, with file and page or row. Arguments: \`query\`, \`limit\`, \`file_id\`. |
| \`read_file\` | Read one file in order, a few passages at a time. Arguments: \`file_id\`, \`offset\`, \`limit\`. |
${knowledgeTools.map((t) => `| \`${t.name}\` | ${t.description} Returns the matching passages; the app does the maths. |`).join('\n')}

${webhookTools.length ? `Not included: ${webhookTools.map((t) => `\`${t.name}\``).join(', ')} (webhook tools need a server and are not exported).\n` : ''}
## Try it without an app

\`\`\`bash
printf '%s\\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"0"}}}' \\
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \\
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | node server.mjs
\`\`\`

Licence: Apache-2.0.
`;

  const files = [
    { path: `${folder}/server.mjs`, content: serverSource, executable: true },
    { path: `${folder}/knowledge.json`, content: JSON.stringify(knowledge) },
    { path: `${folder}/package.json`, content: json({ name: serverName, version: '1.0.0', private: true, type: 'module', description: `Local MCP server for ${assistant.companyName}` }) },
    { path: `${folder}/README.md`, content: readme },
    { path: `${folder}/claude_desktop_config.json`, content: json({ mcpServers: { [serverName]: stdio } }) },
    { path: `${folder}/cursor-mcp.json`, content: json({ mcpServers: { [serverName]: stdio } }) },
    { path: `${folder}/vscode-mcp.json`, content: json({ servers: { [serverName]: { type: 'stdio', ...stdio } } }) },
  ];

  const summary: BundleSummary = {
    folder,
    zipName: `${folder}.zip`,
    files: included.length,
    passages: chunks.length,
    withheldConfidential: withheld,
    skippedUnreadable: documents.length - readable.length,
    webhookToolsSkipped: webhookTools.length,
  };
  return { files, zip: () => makeZip(files, now), summary };
}

export function downloadBundle(input: BundleInput): BundleSummary {
  const { zip, summary } = buildMcpBundle(input);
  const blob = new Blob([zip() as BlobPart], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = summary.zipName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return summary;
}
