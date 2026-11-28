import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildMcpBundle, exportBlockedReason } from '../mcp/buildBundle';
import { buildIndex, createServer, type McpKnowledge } from '../mcp/server.mjs';
import { INITIAL_CUSTOM_TOOLS } from '../mock/developer';
import { INITIAL_DOCUMENTS } from '../mock/documents';
import { DEFAULT_POLICY, INITIAL_ASSISTANT } from '../mock/team';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';

const input = { assistant: INITIAL_ASSISTANT, documents: INITIAL_DOCUMENTS, policy: DEFAULT_POLICY, customTools: INITIAL_CUSTOM_TOOLS };
let dir = '';
let folder = '';

beforeAll(async () => {
  await knowledgeBase.load();
  const bundle = buildMcpBundle(input);
  dir = mkdtempSync(join(tmpdir(), 'plugdin-mcp-'));
  const zipPath = join(dir, 'bundle.zip');
  writeFileSync(zipPath, bundle.zip());
  execFileSync('unzip', ['-q', zipPath, '-d', dir]);
  folder = join(dir, bundle.summary.folder);
});

describe('bundle', () => {
  it('is a valid zip with the expected files', () => {
    expect(execFileSync('unzip', ['-t', join(dir, 'bundle.zip')]).toString()).toMatch(/No errors detected/);
    const names = execFileSync('unzip', ['-Z1', join(dir, 'bundle.zip')]).toString().trim().split('\n');
    for (const n of ['server.mjs', 'knowledge.json', 'README.md', 'package.json', 'claude_desktop_config.json', 'cursor-mcp.json', 'vscode-mcp.json']) {
      expect(names).toContain(`plugdin-mcp-okafor-freight/${n}`);
    }
  });

  it('never contains Confidential text, names or ids', () => {
    const raw = readFileSync(join(folder, 'knowledge.json'), 'utf8');
    const k = JSON.parse(raw) as McpKnowledge;
    expect(k.withheld?.confidential).toBe(2);
    for (const d of INITIAL_DOCUMENTS.filter((d) => d.sensitivity === 'confidential')) {
      expect(raw).not.toContain(d.name);
      expect(raw).not.toContain(d.id);
      for (const c of knowledgeBase.chunksOf(d.id)) expect(raw).not.toContain(c.text);
    }
    expect(k.files.every((f) => f.sensitivity !== 'confidential')).toBe(true);
    expect(k.chunks.length).toBe(12);
  });

  it('exports knowledge-handler tools only, and carries the rules', () => {
    const k = JSON.parse(readFileSync(join(folder, 'knowledge.json'), 'utf8')) as McpKnowledge;
    expect(k.tools?.map((t) => t.name)).toEqual(['calculate_lane_quote']);
    expect(k.rules.neverDo.length).toBeGreaterThan(0);
  });

  it('refuses to export under a device-only policy', () => {
    expect(exportBlockedReason({ ...DEFAULT_POLICY, mode: 'device_only' })).toMatch(/device only/);
    expect(exportBlockedReason(DEFAULT_POLICY)).toBeNull();
  });

  it('config files point at server.mjs with a placeholder path and hold no secrets', () => {
    for (const f of ['claude_desktop_config.json', 'cursor-mcp.json', 'vscode-mcp.json']) {
      const raw = readFileSync(join(folder, f), 'utf8');
      expect(raw).toContain('/ABSOLUTE/PATH/TO/plugdin-mcp-okafor-freight/server.mjs');
      expect(raw).not.toMatch(/Bearer|pgd_live|apiKey/i);
    }
  });
});

describe('retrieval parity with the web app', () => {
  it('ranks the same passages as the in-app BM25 index', () => {
    const k = JSON.parse(readFileSync(join(folder, 'knowledge.json'), 'utf8')) as McpKnowledge;
    const idx = buildIndex(k.chunks);
    const allowed = new Set(k.files.map((f) => f.id));
    for (const q of ['price per kg to Abuja', 'driver overtime night rest', 'customs checklist Apapa Eto', 'margin dropped corridor']) {
      const web = knowledgeBase.search(q, 5, allowed).map((p) => p.id);
      const local = idx.search(q, 5).map((p) => p.id);
      expect(local).toEqual(web);
    }
  });
});

describe('createServer (in process)', () => {
  const k = () => JSON.parse(readFileSync(join(folder, 'knowledge.json'), 'utf8')) as McpKnowledge;
  it('private mode (open only) hides Internal files', () => {
    const s = createServer(k(), { PLUGDIN_MAX_SENSITIVITY: 'open' });
    expect(s.summary.files).toBe(1);
    const res = s.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search_knowledge', arguments: { query: 'driver overtime' } } }) as { result: { content: { text: string }[] } };
    expect(res.result.content[0].text).toMatch(/No passage matched/);
  });
});

/** A real stdio MCP session against the extracted server, the way an MCP app would drive it. */
function session(env: Record<string, string> = {}) {
  const child = spawn(process.execPath, [join(folder, 'server.mjs')], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  const waiting = new Map<number, (m: any) => void>();
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d: string) => {
    buf += d;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      const msg = JSON.parse(line);
      waiting.get(msg.id)?.(msg);
    }
  });
  let n = 0;
  return {
    request: (method: string, params?: unknown) =>
      new Promise<any>((resolve, reject) => {
        const id = ++n;
        const t = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 5000);
        waiting.set(id, (m) => {
          clearTimeout(t);
          resolve(m);
        });
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      }),
    notify: (method: string, params?: unknown) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`),
    raw: (line: string) => child.stdin.write(`${line}\n`),
    close: () => child.kill(),
  };
}

describe('stdio MCP session', () => {
  it('initialize, initialized, tools/list, tools/call', async () => {
    const s = session();
    try {
      const init = await s.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'vitest', version: '0' } });
      expect(init.result.protocolVersion).toBe('2025-06-18');
      expect(init.result.capabilities.tools).toBeDefined();
      expect(init.result.serverInfo.name).toBe('plugdin-okafor-freight');
      s.notify('notifications/initialized');

      const list = await s.request('tools/list');
      expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(['list_files', 'search_knowledge', 'read_file', 'get_rules', 'calculate_lane_quote']);
      for (const t of list.result.tools) expect(t.inputSchema.type).toBe('object');

      const rules = await s.request('tools/call', { name: 'get_rules', arguments: {} });
      expect(rules.result.content[0].text).toMatch(/Cite the exact file name/);
      expect(rules.result.structuredContent.never.join(' ')).toMatch(/Confidential/);

      const files = await s.request('tools/call', { name: 'list_files', arguments: {} });
      expect(files.result.content[0].text).toContain('Lagos_Abuja_Rate_Card_2026.xlsx');
      expect(files.result.content[0].text).not.toMatch(/Northern_Corridor|Annual_Fleet/);
      expect(files.result.content[0].text).toMatch(/2 files withheld/);

      const search = await s.request('tools/call', { name: 'search_knowledge', arguments: { query: 'What is our price per kg to Abuja?', limit: 2 } });
      expect(search.result.isError).toBeUndefined();
      expect(search.result.content[0].text).toMatch(/₦680/);
      expect(search.result.structuredContent.passages[0].file).toBe('Lagos_Abuja_Rate_Card_2026.xlsx');

      const secret = await s.request('tools/call', { name: 'search_knowledge', arguments: { query: 'Clause 14.2 late delivery deduction grace window' } });
      expect(secret.result.content[0].text).not.toMatch(/1\.5 percent|Clause 14/);

      const read = await s.request('tools/call', { name: 'read_file', arguments: { file_id: 'doc-handbook', limit: 2 } });
      expect(read.result.structuredContent.passages).toHaveLength(2);
      expect(read.result.structuredContent.next_offset).toBe(2);

      const blocked = await s.request('tools/call', { name: 'read_file', arguments: { file_id: 'doc-contract' } });
      expect(blocked.result.isError).toBe(true);

      const quote = await s.request('tools/call', { name: 'calculate_lane_quote', arguments: { destination: 'Abuja', weightKg: 620 } });
      expect(quote.result.content[0].text).toMatch(/₦540|₦680/);
      const badQuote = await s.request('tools/call', { name: 'calculate_lane_quote', arguments: { destination: 'Mars' } });
      expect(badQuote.result.isError).toBe(true);
      expect(badQuote.result.content[0].text).toMatch(/weightKg" is required/);

      const unknown = await s.request('tools/call', { name: 'nope', arguments: {} });
      expect(unknown.error.code).toBe(-32602);
      const nomethod = await s.request('resources/list');
      expect(nomethod.error.code).toBe(-32601);
      const ping = await s.request('ping');
      expect(ping.result).toEqual({});
    } finally {
      s.close();
    }
  });

  it('negotiates down to a supported protocol version', async () => {
    const s = session();
    try {
      const init = await s.request('initialize', { protocolVersion: '1999-01-01', capabilities: {}, clientInfo: { name: 'x', version: '0' } });
      expect(init.result.protocolVersion).toBe('2025-06-18');
    } finally {
      s.close();
    }
  });

  it('private mode via env returns Open files only', async () => {
    const s = session({ PLUGDIN_MAX_SENSITIVITY: 'open' });
    try {
      await s.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '0' } });
      const files = await s.request('tools/call', { name: 'list_files', arguments: {} });
      expect(files.result.structuredContent.files.map((f: { sensitivity: string }) => f.sensitivity)).toEqual(['open']);
      expect(files.result.structuredContent.withheld).toBe(5);
    } finally {
      s.close();
    }
  });

  it('survives bad JSON and answers --check', async () => {
    const out = execFileSync(process.execPath, [join(folder, 'server.mjs'), '--check']).toString();
    expect(out).toMatch(/Plugdin MCP server OK: Ada for Okafor Freight\. 4 files/);
    const s = session();
    try {
      s.raw('{not json');
      const ping = await s.request('ping');
      expect(ping.result).toEqual({});
    } finally {
      s.close();
    }
  });
});
