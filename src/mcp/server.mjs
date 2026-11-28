#!/usr/bin/env node
// Plugdin local MCP server. Zero dependencies. Node 18+.
// Speaks MCP over stdio (newline-delimited JSON-RPC 2.0) and answers from ./knowledge.json on this computer.
// It makes no network calls and writes no logs of your questions.
//
// Environment:
//   PLUGDIN_MAX_SENSITIVITY  "internal" (default) or "open". "open" returns Open files only.
//   PLUGDIN_KNOWLEDGE        Path to a different knowledge.json.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const SERVER_VERSION = '1.0.0';
const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const RANK = { open: 0, internal: 1, confidential: 2 };

// ---- text + BM25 (kept in step with src/services/knowledge in the Plugdin web app) ----
const STOPWORDS = new Set(
  (
    'a an and are as at be but by for from has have how i if in into is it its of on or our s so than that the their ' +
    'then there these this to us was we were what when where which who why will with you your do does did can could ' +
    'should would about all any me my not no per'
  ).split(' ')
);

function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

export function tokenize(text) {
  const raw = text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.,]*[\p{L}\p{N}]|[\p{L}\p{N}]/gu) ?? [];
  const out = [];
  for (const word of raw) {
    const w = word.replace(/[.,]+$/g, '');
    if (!w || STOPWORDS.has(w)) continue;
    out.push(stem(w));
  }
  return out;
}

const K1 = 1.4;
const B = 0.75;

export function buildIndex(chunks) {
  const entries = [];
  const df = new Map();
  let totalLen = 0;
  for (const chunk of chunks) {
    const tokens = tokenize(`${chunk.docName.replace(/[_.-]+/g, ' ')} ${chunk.text}`);
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    entries.push({ chunk, tf, len: tokens.length });
    totalLen += tokens.length;
  }
  return {
    search(query, k, allow) {
      const q = [...new Set(tokenize(query))];
      if (!q.length || !entries.length) return [];
      const n = entries.length;
      const avg = totalLen / n || 1;
      const scored = [];
      for (const e of entries) {
        if (allow && !allow(e.chunk)) continue;
        let score = 0;
        for (const t of q) {
          const f = e.tf.get(t);
          if (!f) continue;
          const d = df.get(t) ?? 0;
          const idf = Math.log(1 + (n - d + 0.5) / (d + 0.5));
          score += idf * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * e.len) / avg)));
        }
        if (score > 0) scored.push({ ...e.chunk, score });
      }
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, k);
    },
  };
}

// ---- tools ----
function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workspace';
}

function validateArgs(schema, args) {
  const props = schema?.properties ?? {};
  const errors = [];
  for (const key of schema?.required ?? []) {
    if (args[key] === undefined || args[key] === null || args[key] === '') errors.push(`"${key}" is required`);
  }
  for (const [key, value] of Object.entries(args)) {
    const def = props[key];
    if (!def || value === undefined) continue;
    if (def.type === 'string' && typeof value !== 'string') errors.push(`"${key}" must be a string`);
    if (def.type === 'number' && typeof value !== 'number') errors.push(`"${key}" must be a number`);
    if (def.type === 'boolean' && typeof value !== 'boolean') errors.push(`"${key}" must be true or false`);
    if (def.enum && !def.enum.includes(value)) errors.push(`"${key}" must be one of: ${def.enum.join(', ')}`);
    if (typeof def.minimum === 'number' && typeof value === 'number' && value < def.minimum) errors.push(`"${key}" must be at least ${def.minimum}`);
  }
  return errors;
}

export function createServer(knowledge, env = {}) {
  const ceilingName = env.PLUGDIN_MAX_SENSITIVITY === 'open' ? 'open' : 'internal';
  const ceiling = RANK[ceilingName];
  const docs = new Map(knowledge.files.map((f) => [f.id, f]));
  // Confidential files are never in the bundle. This check also drops anything above the ceiling.
  const visible = (docId) => {
    const d = docs.get(docId);
    return !!d && RANK[d.sensitivity] <= ceiling && d.sensitivity !== 'confidential';
  };
  const chunks = knowledge.chunks.filter((c) => visible(c.docId));
  const index = buildIndex(chunks);
  const visibleFiles = knowledge.files.filter((f) => visible(f.id));
  const hiddenByCeiling = knowledge.files.length - visibleFiles.length;
  const withheld = (knowledge.withheld?.confidential ?? 0) + hiddenByCeiling;
  const company = knowledge.workspace.company;

  const customTools = (knowledge.tools ?? [])
    .filter((t) => t.handler === 'knowledge')
    .map((t) => ({ name: t.name, description: t.description, schema: t.inputSchema }));
  const reserved = new Set(['list_files', 'search_knowledge', 'read_file', 'get_rules']);

  const tools = [
    {
      name: 'list_files',
      description: `List the files ${knowledge.workspace.assistant} can read for ${company}. Confidential files are withheld and never listed by name.`,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: 'search_knowledge',
      description: `Search ${company}'s files and return the best matching passages with file name and page or row. Answer only from these passages and cite them.`,
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'What to look for, in plain words.' },
          limit: { type: 'number', description: 'How many passages to return (1 to 10). Default 5.', minimum: 1 },
          file_id: { type: 'string', description: 'Optional: only search this file (an id from list_files).' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: 'read_file',
      description: 'Read a file in order, a few passages at a time. Use offset to page through it.',
      inputSchema: {
        type: 'object',
        properties: {
          file_id: { type: 'string', description: 'An id from list_files.' },
          offset: { type: 'number', description: 'First passage number, starting at 0.', minimum: 0 },
          limit: { type: 'number', description: 'Passages to return (1 to 20). Default 8.', minimum: 1 },
        },
        required: ['file_id'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
      name: 'get_rules',
      description: `Get ${knowledge.workspace.assistant}'s rules: tone, what to always do, what to never do, and what to say when the files don't have the answer. Follow them when you answer.`,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ...customTools
      .filter((t) => !reserved.has(t.name))
      .map((t) => ({
        name: t.name,
        description: `${t.description} Returns the matching passages from the files; you do the calculation.`,
        inputSchema: t.schema ?? { type: 'object', properties: {} },
        annotations: { readOnlyHint: true, openWorldHint: false },
      })),
  ];

  const text = (t, structured) => ({ content: [{ type: 'text', text: t }], ...(structured ? { structuredContent: structured } : {}) });
  const fail = (t) => ({ content: [{ type: 'text', text: t }], isError: true });
  const passageText = (ps) =>
    ps.map((p, i) => `[${i + 1}] ${p.docName} (${p.locator})\n${p.text}`).join('\n\n');
  const pub = (p) => ({ file_id: p.docId, file: p.docName, locator: p.locator, text: p.text, score: Number(p.score.toFixed(3)) });

  function callTool(name, args) {
    if (name === 'list_files') {
      const files = visibleFiles.map((f) => ({ id: f.id, name: f.name, type: f.type, pages: f.pages, sensitivity: f.sensitivity, passages: f.chunkCount }));
      const note = withheld > 0 ? `${withheld} file${withheld === 1 ? '' : 's'} withheld by Confidential or sensitivity rules.` : 'No files withheld.';
      return text(`${files.map((f) => `- ${f.name} [${f.id}] · ${f.type} · ${f.pages} pages · ${f.sensitivity}`).join('\n') || '(no files)'}\n\n${note}`, { files, withheld });
    }
    if (name === 'get_rules') {
      const r = knowledge.rules;
      const out = {
        assistant: knowledge.workspace.assistant,
        company,
        job: knowledge.workspace.jobLine,
        tone: r.tone,
        always: r.alwaysDo,
        never: r.neverDo,
        when_unsure: r.unknownReply,
        data_rules: [
          'Answer only from passages returned by the tools. Cite the file and page or row.',
          'Confidential files are not available through this server. Do not guess their contents.',
          `This server is set to "${ceilingName}" files${ceilingName === 'open' ? ' only (private mode)' : ' and below'}.`,
        ],
      };
      const lines = [
        `${out.assistant} for ${company}. ${out.job}`,
        `Tone: ${out.tone}`,
        `Always:\n${out.always.map((x) => `- ${x}`).join('\n') || '- (none)'}`,
        `Never:\n${out.never.map((x) => `- ${x}`).join('\n') || '- (none)'}`,
        `If the files don't have the answer, say: ${out.when_unsure}`,
        `Data rules:\n${out.data_rules.map((x) => `- ${x}`).join('\n')}`,
      ];
      return text(lines.join('\n\n'), out);
    }
    if (name === 'search_knowledge') {
      const errs = validateArgs(tools[1].inputSchema, args);
      if (errs.length) return fail(`Bad arguments: ${errs.join('; ')}.`);
      if (args.file_id && !visible(args.file_id)) return fail(`No readable file with id "${args.file_id}". Call list_files to see ids.`);
      const k = Math.min(10, Math.max(1, Math.floor(args.limit ?? 5)));
      const hits = index.search(args.query, k, args.file_id ? (c) => c.docId === args.file_id : undefined);
      if (!hits.length) return text(`No passage matched. ${knowledge.rules.unknownReply}`, { passages: [] });
      return text(passageText(hits), { passages: hits.map(pub) });
    }
    if (name === 'read_file') {
      const errs = validateArgs(tools[2].inputSchema, args);
      if (errs.length) return fail(`Bad arguments: ${errs.join('; ')}.`);
      if (!visible(args.file_id)) return fail(`No readable file with id "${args.file_id}". Call list_files to see ids.`);
      const all = chunks.filter((c) => c.docId === args.file_id);
      const offset = Math.max(0, Math.floor(args.offset ?? 0));
      const limit = Math.min(20, Math.max(1, Math.floor(args.limit ?? 8)));
      const page = all.slice(offset, offset + limit).map((c) => ({ ...c, score: 0 }));
      const next = offset + limit < all.length ? offset + limit : null;
      return text(`${passageText(page)}\n\n${next === null ? '(end of file)' : `More: call read_file with offset ${next}.`}`, { total: all.length, offset, next_offset: next, passages: page.map(pub) });
    }
    const custom = customTools.find((t) => t.name === name && !reserved.has(t.name));
    if (custom) {
      const errs = validateArgs(custom.schema, args);
      if (errs.length) return fail(`Bad arguments: ${errs.join('; ')}.`);
      const q = `${name.replace(/_/g, ' ')} ${Object.entries(args).map(([k, v]) => `${k} ${v}`).join(' ')}`;
      const hits = index.search(q, 5);
      if (!hits.length) return text(`No passage matched. ${knowledge.rules.unknownReply}`, { arguments: args, passages: [] });
      return text(`Arguments: ${JSON.stringify(args)}\n\n${passageText(hits)}`, { arguments: args, passages: hits.map(pub) });
    }
    return null;
  }

  const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
  const err = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

  /** Handle one JSON-RPC message. Returns a response object, or null for notifications. */
  function handle(msg) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return msg && 'id' in msg ? err(msg.id ?? null, -32600, 'Invalid request') : err(null, -32600, 'Invalid request');
    }
    const isNotification = !('id' in msg);
    const id = msg.id;
    const params = msg.params ?? {};
    if (isNotification) return null;
    switch (msg.method) {
      case 'initialize': {
        const wanted = params.protocolVersion;
        return ok(id, {
          protocolVersion: SUPPORTED_PROTOCOLS.includes(wanted) ? wanted : SUPPORTED_PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: `plugdin-${slug(company)}`, title: `${knowledge.workspace.assistant} · ${company}`, version: SERVER_VERSION },
          instructions: `Search ${company}'s own files with search_knowledge. Call get_rules first and follow it. Cite the file and page or row for every fact. Confidential files are not available here.`,
        });
      }
      case 'ping':
        return ok(id, {});
      case 'tools/list':
        return ok(id, { tools });
      case 'tools/call': {
        const name = params.name;
        if (typeof name !== 'string') return err(id, -32602, 'tools/call needs a tool name');
        const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
        let result;
        try {
          result = callTool(name, args);
        } catch (e) {
          return ok(id, fail(`Tool failed: ${e instanceof Error ? e.message : String(e)}`));
        }
        if (result === null) return err(id, -32602, `Unknown tool: ${name}`);
        return ok(id, result);
      }
      default:
        return err(id, -32601, `Method not found: ${msg.method}`);
    }
  }

  return {
    handle,
    tools,
    summary: { company, assistant: knowledge.workspace.assistant, files: visibleFiles.length, passages: chunks.length, withheld, ceiling: ceilingName },
  };
}

export function loadKnowledge(path) {
  const url = path ? pathToFileURL(path) : new URL('./knowledge.json', import.meta.url);
  const data = JSON.parse(readFileSync(url, 'utf8'));
  if (data?.format !== 'plugdin-knowledge/1') throw new Error('knowledge.json is not a Plugdin export');
  return data;
}

export function runStdio(server, input = process.stdin, output = process.stdout) {
  let buf = '';
  input.setEncoding('utf8');
  input.on('data', (data) => {
    buf += data;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        output.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
        continue;
      }
      const res = server.handle(msg);
      if (res) output.write(`${JSON.stringify(res)}\n`);
    }
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  try {
    const knowledge = loadKnowledge(process.env.PLUGDIN_KNOWLEDGE);
    const server = createServer(knowledge, process.env);
    if (process.argv.includes('--check')) {
      const s = server.summary;
      process.stdout.write(`Plugdin MCP server OK: ${s.assistant} for ${s.company}. ${s.files} files, ${s.passages} passages, ${s.withheld} withheld, sensitivity ceiling "${s.ceiling}".\n`);
    } else {
      process.stderr.write(`plugdin-mcp: ${server.summary.assistant} for ${server.summary.company} ready (${server.summary.files} files). Waiting for an MCP client on stdin.\n`);
      runStdio(server);
    }
  } catch (e) {
    process.stderr.write(`plugdin-mcp: ${e instanceof Error ? e.message : String(e)}\n`);
    process.exit(1);
  }
}
